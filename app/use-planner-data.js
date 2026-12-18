"use client";

import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { demoRecords, nextStamp, todayKey } from "./task-model";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
let client;
export function authClient() {
  if (!url || !key || typeof window === "undefined") return null;
  client ??= createClient(url, key);
  return client;
}
export const cloudConfigured = Boolean(url && key);

const storeKey = (owner) => "planner22:data:" + owner;
const empty = () => ({ records: {}, pending: {} });
const unloaded = empty();
function load(owner) {
  return JSON.parse(localStorage.getItem(storeKey(owner)) || "null") ?? empty();
}
function store(owner, data) {
  localStorage.setItem(storeKey(owner), JSON.stringify(data));
}
function mergeCloud(records, incoming) {
  for (const row of incoming) {
    if (row.stamp > (records[row.id]?.stamp || "")) records[row.id] = row;
  }
}

export function usePlannerData() {
  const [session, setSession] = useState(undefined);
  const [snapshot, setSnapshot] = useState({ owner: null, data: empty() });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const busy = useRef(new Set());
  const current = useRef(null);
  const owner = session === undefined ? null : session?.user.id || "guest";
  current.current = { owner, session };

  useEffect(() => {
    const auth = authClient();
    if (!auth) { setSession(null); return; }
    const { data } = auth.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    function connection() { setOnline(navigator.onLine); }
    connection();
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
    };
  }, []);

  useEffect(() => {
    if (!owner) return;
    function refresh() {
      try {
        if (owner === "guest" && !localStorage.getItem(storeKey(owner))) {
          store(owner, { records: demoRecords(todayKey()), pending: {} });
        }
        setSnapshot({ owner, data: load(owner) });
      } catch {
        setError("Не удалось прочитать данные браузера");
      }
    }
    setStatus("");
    setError("");
    refresh();
    const onStorage = (event) => { if (event.key === storeKey(owner)) refresh(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [owner]);

  const change = useCallback((edits) => {
    if (!owner) return false;
    try {
      const data = load(owner);
      for (const [id, value] of edits) {
        const stamp = nextStamp(data.records[id]?.stamp);
        data.records[id] = { id, stamp, data: value };
        if (owner !== "guest") data.pending[id] = stamp;
      }
      store(owner, data);
      setSnapshot({ owner, data });
      setError("");
      return true;
    } catch {
      setError("Не удалось сохранить данные в браузере");
      return false;
    }
  }, [owner]);

  const sync = useCallback(async () => {
    const { owner, session } = current.current;
    if (!session || !navigator.onLine || busy.current.has(owner)) return;
    busy.current.add(owner);
    setStatus("Синхронизация…");
    const updateStatus = (message) => { if (current.current.owner === owner) setStatus(message); };
    try {
      const initial = load(owner);
      const pending = Object.keys(initial.pending).map((id) => initial.records[id]).filter(Boolean);
      let cursor = null;
      let offset = 0;
      const incoming = {};
      do {
        if (current.current.owner !== owner) return;
        const changes = pending.slice(offset, offset + 100);
        const response = await fetch("/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + current.current.session.access_token, "Content-Type": "application/json" },
          body: JSON.stringify({ changes, cursor }),
          signal: AbortSignal.timeout(15000),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        mergeCloud(incoming, result.records);
        cursor = result.next;
        offset += changes.length;
      } while (cursor || offset < pending.length);
      const data = load(owner);
      for (const row of pending) {
        if (data.pending[row.id] === row.stamp) delete data.pending[row.id];
      }
      mergeCloud(data.records, Object.values(incoming));
      for (const [id, stamp] of Object.entries(data.pending)) {
        if (data.records[id]?.stamp !== stamp) delete data.pending[id];
      }
      store(owner, data);
      if (current.current.owner === owner) setSnapshot({ owner, data });
      updateStatus(Object.keys(data.pending).length ? "Есть изменения для отправки" : "Синхронизировано");
    } catch (error) {
      updateStatus(error.message || "Ошибка синхронизации");
    } finally {
      busy.current.delete(owner);
    }
  }, []);

  const data = snapshot.owner === owner ? snapshot.data : unloaded;
  const count = Object.keys(data.pending).length;
  useEffect(() => {
    if (!session || !online || snapshot.owner !== owner) return;
    const immediate = setTimeout(sync, 400);
    const interval = setInterval(sync, 20000);
    window.addEventListener("focus", sync);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
      window.removeEventListener("focus", sync);
    };
  }, [session, online, owner, snapshot.owner, count, sync]);

  function importGuest() {
    try {
      const guest = load("guest");
      const tasks = Object.values(guest.records).filter(({ id, data }) => id.startsWith("t:") && data && !data.demo);
      const taskIds = new Set(tasks.map(({ id }) => id));
      const accountRecords = load(owner).records;
      const edits = Object.values(guest.records).filter(({ id, data }) =>
        data && (taskIds.has(id) || (id.startsWith("c:") && taskIds.has(id.slice(2, -11)))) && !Object.hasOwn(accountRecords, id),
      ).map(({ id, data }) => [id, data]);
      if (edits.length === 0) return 0;
      return change(edits) ? edits.length : null;
    } catch {
      setError("Не удалось прочитать задачи с этого устройства");
      return null;
    }
  }

  return {
    ready: Boolean(owner && snapshot.owner === owner), records: data.records, change,
    session, online, status: !online ? "Без интернета" : session ? status || "Ожидает синхронизации" : "На этом устройстве",
    error, sync, importGuest,
  };
}
