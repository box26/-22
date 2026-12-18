import { Cloud, Download, Moon, Sun, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { categories, priorities, repeats, shiftDay, tasksOnDay } from "./task-model";
import { cloudConfigured } from "./use-planner-data";

function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} onCancel={(event) => { event.preventDefault(); close(); }} aria-label={title}>
    <div className="dialog-head"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Закрыть" onClick={close}><X size={21} /></button></div>
    {children}
  </dialog>;
}

export function TaskDialog({ task, save, remove, close }) {
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [date, setDate] = useState(task.date);
  const [start, setStart] = useState(task.start);

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    values.title = values.title.trim();
    values.notes = values.notes.trim();
    if (!values.title) { setError("Введите название задачи."); return; }
    if (values.end && (!values.start || values.end <= values.start)) {
      setError("Время окончания должно быть позже времени начала."); return;
    }
    if (!values.date) Object.assign(values, { start: "", end: "", reminder: "", repeat: "none" });
    if (!values.start) Object.assign(values, { start: "", end: "", reminder: "" });
    save(values);
  }

  return <Dialog title={task.id ? "Редактировать задачу" : "Новая задача"} close={close}>
    <form className="task-form" onSubmit={submit}>
      <label>Название<input name="title" defaultValue={task.title} autoFocus required maxLength={120} placeholder="Что нужно сделать?" /></label>
      <div className="form-grid">
        <label>Категория<select name="category" defaultValue={task.category}>{Object.entries(categories).map(([id, [name]]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Приоритет<select name="priority" defaultValue={task.priority}>{Object.entries(priorities).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      </div>
      <div className="form-grid time-grid">
        <label>Дата<input type="date" name="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label>Начало<input type="time" name="start" value={start} onChange={(event) => setStart(event.target.value)} disabled={!date} /></label>
        <label>Окончание<input type="time" name="end" defaultValue={task.end} disabled={!date || !start} /></label>
      </div>
      <div className="form-grid">
        <label>Повтор<select name="repeat" defaultValue={task.repeat} disabled={!date}>{Object.entries(repeats).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Напоминание<select name="reminder" defaultValue={task.reminder} disabled={!date || !start}>
          <option value="">Без напоминания</option><option value="0">В момент начала</option><option value="5">За 5 минут</option>
          <option value="15">За 15 минут</option><option value="30">За 30 минут</option><option value="60">За час</option><option value="1440">За день</option>
        </select></label>
      </div>
      <label>Заметки<textarea name="notes" defaultValue={task.notes} maxLength={1200} rows={3} placeholder="Дополнительные детали" /></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      {confirm && <p className="form-error">Удалить задачу и все её повторы?</p>}
      <div className="dialog-actions">
        {task.id && <button className="danger" type="button" onClick={() => confirm ? remove() : setConfirm(true)}><Trash2 size={17} />{confirm ? "Да, удалить" : "Удалить"}</button>}
        <button type="button" className="secondary" onClick={confirm ? () => setConfirm(false) : close}>Отмена</button>
        {!confirm && <button className="primary" type="submit">Сохранить</button>}
      </div>
    </form>
  </Dialog>;
}

export function AccountDialog({ close, theme, toggleTheme, data, install, signIn, notify, removeDemo }) {
  const [mode, setMode] = useState("login");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const credentials = { email: fields.get("email"), password: fields.get("password") };
    setWorking(true);
    setError("");
    setInfo("");
    try {
      const auth = signIn().auth;
      const result = mode === "login" ? await auth.signInWithPassword(credentials) :
        await auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin } });
      if (result.error) {
        const friendly = { invalid_credentials: "Проверьте email и пароль.", email_not_confirmed: "Подтвердите email по ссылке в письме.", signup_disabled: "Регистрация отключена для этого проекта." };
        setError(friendly[result.error.code] || result.error.message);
      } else if (!result.data.session) setInfo("Проверьте почту и подтвердите регистрацию по ссылке.");
    } catch {
      setError("Не удалось подключиться к сервису входа.");
    } finally {
      setWorking(false);
    }
  }

  return <Dialog title="Настройки" close={close}>
    <div className="account-body">
      <section className="setting-section"><h3><Cloud size={18} /> Синхронизация</h3>
        {data.session ? <><p>{data.session.user.email} · {data.status}</p>
          <div className="setting-actions">
            <button className="secondary" onClick={data.sync}>Синхронизировать</button>
            <button className="secondary" onClick={() => {
              const count = data.importGuest();
              if (count !== null) notify(count ? "Локальные задачи добавлены в аккаунт" : "Новых локальных задач нет");
            }}>Добавить локальные задачи</button>
            <button className="link-button" onClick={async () => {
              const result = await signIn().auth.signOut({ scope: "local" });
              if (result.error) setError(result.error.message);
            }}>Выйти</button>
          </div></> : cloudConfigured ? <form className="task-form" onSubmit={submit}>
          <p>Войдите с тем же email на телефоне и компьютере.</p>
          <label>Email<input type="email" name="email" autoComplete="email" required placeholder="name@example.com" /></label>
          <label>Пароль<input type="password" name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={6} /></label>
          <div className="setting-actions"><button className="primary" type="submit" disabled={working}>{mode === "login" ? "Войти" : "Создать аккаунт"}</button>
            <button type="button" className="link-button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setInfo(""); }}>{mode === "login" ? "Регистрация" : "У меня есть аккаунт"}</button></div>
        </form> : <p>Задачи сохраняются в этом браузере. Для синхронизации подключите Supabase по инструкции в README.</p>}
        {error && <p role="alert" className="form-error">{error}</p>}
        {info && <p role="status">{info}</p>}
      </section>
      <section className="setting-section"><h3>{theme === "light" ? <Sun size={18} /> : <Moon size={18} />} Оформление</h3>
        <button className="secondary" onClick={toggleTheme}>{theme === "light" ? "Включить тёмную тему" : "Включить светлую тему"}</button></section>
      <section className="setting-section"><h3><Download size={18} /> Установка</h3>
        {install ? <button className="secondary" onClick={() => install.prompt()}>Установить приложение</button> : <p>Откройте меню Chrome или Edge и выберите «Установить приложение» или «Добавить на главный экран», когда браузер предложит установку.</p>}</section>
      {Object.values(data.records).some(({ data }) => data?.demo) && <section className="setting-section"><button className="danger" onClick={removeDemo}><Trash2 size={17} /> Удалить демонстрационные задачи</button></section>}
    </div>
  </Dialog>;
}

export function useReminders({ today, tasks, records, now, ready, owner }) {
  const [alerts, setAlerts] = useState([]);
  const storageKey = "planner22:reminders:" + (owner || "guest");
  function read() { return JSON.parse(localStorage.getItem(storageKey) || "{}"); }
  function write(settings) { localStorage.setItem(storageKey, JSON.stringify(settings)); }
  function update(id, snoozedUntil) {
    const settings = read();
    settings[id] = { ...(settings[id] || {}), snoozedUntil, dismissed: !snoozedUntil };
    write(settings);
    setAlerts((current) => current.filter((alert) => alert.id !== id));
  }
  useEffect(() => {
    if (!today || !ready) { setAlerts([]); return; }
    const upcoming = [-1, 0, 1].flatMap((offset) => tasksOnDay(tasks, shiftDay(today, offset), records));
    const settings = read();
    const active = [];
    for (const task of upcoming) {
      if (task.done || !task.start || !task.reminder) continue;
      const due = new Date(task.day + "T" + task.start).getTime();
      const trigger = due - Number(task.reminder) * 60000;
      const id = task.key + ":" + task.day + ":" + task.start + ":" + task.reminder;
      const preference = settings[id] || {};
      const alertAt = preference.snoozedUntil || trigger;
      if (preference.dismissed || now < alertAt || now > Math.max(due, alertAt) + 3600000) continue;
      active.push({ id, task });
      if (preference.notifiedAt === alertAt) continue;
      settings[id] = { ...preference, notifiedAt: alertAt };
      write(settings);
      if ("Notification" in window && Notification.permission === "granted") {
        const options = { body: task.title + " · " + task.start, tag: id, icon: "/icon-192.png" };
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.getRegistration().then((registration) => {
            if (registration?.active) return registration.showNotification("Напоминание", options);
            return new Notification("Напоминание", options);
          }).catch(() => {});
        } else {
          try { new Notification("Напоминание", options); } catch {}
        }
      }
    }
    setAlerts((current) => {
      const signature = (items) => items.map(({ id, task }) => id + task.title).join("|");
      return signature(current) === signature(active) ? current : active;
    });
  // Tasks are derived from records on each render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, records, now, ready, storageKey]);

  return {
    alerts,
    snooze: (id) => update(id, Date.now() + 600000),
    dismiss: (id) => update(id, 0),
    enable: async () => {
      if (!("Notification" in window)) return "Браузер не поддерживает системные уведомления";
      try {
        const permission = await Notification.requestPermission();
        return permission === "granted" ? "Системные уведомления включены" : "Разрешите уведомления в настройках браузера";
      } catch { return "Не удалось включить системные уведомления"; }
    },
  };
}
