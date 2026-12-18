"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nextStamp } from "./task-model";

const storagePrefix = "planner22:data:";
const sharedKey = storagePrefix + "shared";
const accessMarker = "planner22:unlocked-until";
const accessLifetime = 30 * 24 * 60 * 60 * 1000;
const empty = { records: {}, pending: {} };

function load(key = sharedKey) {
  return JSON.parse(localStorage.getItem(key) || "null") ?? { records: {}, pending: {} };
}

function store(data) {
  localStorage.setItem(sharedKey, JSON.stringify(data));
}

function mergeCloud(records, incoming) {
  for (const row of incoming) {
    if (row.stamp > (records[row.id]?.stamp || "")) records[row.id] = row;
  }
}

function migrateLocalTasks() {
  const data = load();
  if (data.imported) return data;

  const guest = load(storagePrefix + "guest");
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const project = projectUrl ? new URL(projectUrl).hostname.split(".")[0] : "";
  const oldSession = JSON.parse(localStorage.getItem("sb-" + project + "-auth-token") || "null");
  const oldOwner = oldSession?.user?.id;
  const accountKeys = Object.keys(localStorage).filter((key) =>
    key.startsWith(storagePrefix) && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(key.slice(storagePrefix.length)),
  );
  const accountKey = oldOwner ? storagePrefix + oldOwner : accountKeys.length === 1 ? accountKeys[0] : null;
  const sources = accountKey ? [guest, load(accountKey)] : [guest];

  for (const source of sources) {
    const taskIds = new Set(Object.values(source.records)
      .filter(({ id, data }) => id.startsWith("t:") && data && !data.demo).map(({ id }) => id));
    for (const row of Object.values(source.records)) {
      const taskId = row.id.startsWith("c:") ? row.id.slice(2, -11) : row.id;
      const pendingDeletion = source !== guest && row.data === null && Object.hasOwn(source.pending, row.id);
      if (!taskIds.has(taskId) && !pendingDeletion) continue;
      if (row.stamp <= (data.records[row.id]?.stamp || "")) continue;
      data.records[row.id] = row;
      data.pending[row.id] = row.stamp;
    }
  }

  data.imported = true;
  store(data);
  return data;
}

export function usePlannerData() {
  const [unlocked, setUnlocked] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const busy = useRef(false);
  const access = useRef(false);

  const remember = useCallback((allowed) => {
    access.current = allowed;
    try {
      if (allowed) localStorage.setItem(accessMarker, String(Date.now() + accessLifetime));
      else localStorage.removeItem(accessMarker);
    } catch {
      // The access cookie still works when the offline marker cannot be stored.
    }
    if (!allowed) {
      setSnapshot(null);
      setStatus("");
    }
    setUnlocked(allowed);
  }, []);

  useEffect(() => {
    let active = true;
    async function checkAccess() {
      try {
        const response = await fetch("/api/access", { cache: "no-store", signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error();
        const { unlocked } = await response.json();
        if (active) remember(unlocked === true);
      } catch {
        if (!active) return;
        let allowed = false;
        try { allowed = Number(localStorage.getItem(accessMarker)) > Date.now(); } catch {}
        access.current = allowed;
        setUnlocked(allowed);
      }
    }
    function connection() { setOnline(navigator.onLine); }
    function onStorage(event) {
      if (event.key === accessMarker && !event.newValue) {
        access.current = false;
        setSnapshot(null);
        setStatus("");
        setUnlocked(false);
      } else if (event.key === accessMarker && !access.current) {
        checkAccess();
      }
    }

    connection();
    checkAccess();
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("storage", onStorage);
    };
  }, [remember]);

  useEffect(() => {
    if (!unlocked) return;
    try {
      setSnapshot(migrateLocalTasks());
      setError("");
    } catch {
      setError("Не удалось прочитать данные браузера");
    }
    function onStorage(event) {
      if (event.key !== sharedKey || !access.current) return;
      try { setSnapshot(load()); } catch { setError("Не удалось прочитать данные браузера"); }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [unlocked]);

  const change = useCallback((edits) => {
    if (!access.current) return false;
    try {
      const data = load();
      for (const [id, value] of edits) {
        const stamp = nextStamp(data.records[id]?.stamp);
        data.records[id] = { id, stamp, data: value };
        data.pending[id] = stamp;
      }
      store(data);
      setSnapshot(data);
      setError("");
      return true;
    } catch {
      setError("Не удалось сохранить данные в браузере");
      return false;
    }
  }, []);

  const sync = useCallback(async () => {
    if (!access.current || !navigator.onLine || busy.current) return;
    busy.current = true;
    setStatus("Синхронизация…");
    try {
      const initial = load();
      const pending = Object.keys(initial.pending).map((id) => initial.records[id]).filter(Boolean);
      let cursor = null;
      let offset = 0;
      const incoming = {};
      do {
        const changes = pending.slice(offset, offset + 100);
        const response = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ changes, cursor }),
          signal: AbortSignal.timeout(15000),
        });
        if (!access.current) return;
        if (response.status === 401) { remember(false); return; }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        mergeCloud(incoming, result.records);
        cursor = result.next;
        offset += changes.length;
      } while (cursor || offset < pending.length);
      if (!access.current) return;

      const data = load();
      for (const row of pending) {
        if (data.pending[row.id] === row.stamp) delete data.pending[row.id];
      }
      mergeCloud(data.records, Object.values(incoming));
      for (const [id, stamp] of Object.entries(data.pending)) {
        if (data.records[id]?.stamp !== stamp) delete data.pending[id];
      }
      store(data);
      setSnapshot(data);
      setStatus(Object.keys(data.pending).length ? "Есть изменения для отправки" : "Синхронизировано");
    } catch {
      if (access.current) setStatus("Ожидает повторной синхронизации");
    } finally {
      busy.current = false;
    }
  }, [remember]);

  const data = snapshot ?? empty;
  const ready = Boolean(unlocked && snapshot);
  const pendingVersion = Object.values(data.pending).join(",");
  useEffect(() => {
    if (!ready || !online) return;
    const immediate = setTimeout(sync, 400);
    const interval = setInterval(sync, 10000);
    window.addEventListener("focus", sync);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
      window.removeEventListener("focus", sync);
    };
  }, [ready, online, pendingVersion, sync]);

  async function unlock(code) {
    try {
      const response = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        signal: AbortSignal.timeout(10000),
      });
      const result = await response.json();
      if (!response.ok) return result.error || "Не удалось открыть планировщик";
      remember(true);
      return "";
    } catch {
      return "Для входа подключитесь к интернету";
    }
  }

  async function lock() {
    try {
      const response = await fetch("/api/access", { method: "DELETE", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error();
      remember(false);
      return "";
    } catch {
      return "Не удалось закрыть доступ. Проверьте подключение к интернету.";
    }
  }

  return {
    unlocked, ready, records: ready ? data.records : empty.records, change,
    status: !online ? "Без интернета" : status || "Ожидает синхронизации",
    error, sync, lock, unlock,
  };
}
