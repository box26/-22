"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownRight, ArrowRight, BarChart3, Bell, CalendarCheck, CalendarDays, Check, ChevronLeft,
  ChevronRight, CircleAlert, Clock3, Cloud, LayoutGrid, ListTodo, Moon, Plus, Search,
  Settings, Sun, UserRound,
} from "lucide-react";
import { authClient, usePlannerData } from "./use-planner-data";
import {
  capitalize, categories, dateKey, humanDate, isLate, newId, occurrence, parseDay, recordsToTasks,
  shiftDay, shortDate, tasksOnDay, todayKey,
} from "./task-model";
import { Analytics, Calendar, Schedule, TaskList } from "./planner-views";
import { AccountDialog, TaskDialog, useReminders } from "./planner-dialogs";

const nav = [
  ["today", "Мой день", LayoutGrid],
  ["tasks", "Задачи", ListTodo],
  ["calendar", "Календарь", CalendarDays],
  ["schedule", "Расписание", Clock3],
  ["analytics", "Аналитика", BarChart3],
];
const descriptions = {
  tasks: "Все дела, сроки и приоритеты в одном месте.",
  calendar: "Выберите день, чтобы посмотреть запланированные дела.",
  schedule: "Распределяйте задачи по времени в течение дня.",
  analytics: "Следите за тем, как меняется ваша продуктивность.",
};

export default function Planner() {
  const data = usePlannerData();
  const [view, setView] = useState("today");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [now, setNow] = useState(null);
  const [theme, setTheme] = useState("light");
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [account, setAccount] = useState(false);
  const [showNotices, setShowNotices] = useState(false);
  const [message, setMessage] = useState("");
  const [install, setInstall] = useState(null);

  useEffect(() => {
    const today = todayKey();
    setDay(today);
    setMonth(today.slice(0, 7) + "-01");
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 15000);
    setTheme(localStorage.getItem("planner22:theme") === "dark" ? "dark" : "light");
    const installHandler = (event) => { event.preventDefault(); setInstall(event); };
    window.addEventListener("beforeinstallprompt", installHandler);
    const installed = () => setInstall(null);
    window.addEventListener("appinstalled", installed);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((registration) => {
        registration.active?.postMessage({
          type: "CACHE_SHELL",
          paths: performance.getEntriesByType("resource").map((resource) => resource.name),
        });
      }).catch(() => {});
    }
    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeinstallprompt", installHandler);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#111e1a" : "#173c32");
  }, [theme]);

  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(""), 3500);
    return () => clearTimeout(timeout);
  }, [message]);

  const today = now ? dateKey(new Date(now)) : "";
  const tasks = recordsToTasks(data.records);
  const todayTasks = today ? tasksOnDay(tasks, today, data.records) : [];
  const selectedTasks = day ? tasksOnDay(tasks, day, data.records) : [];
  const done = todayTasks.filter((task) => task.done).length;
  const remaining = todayTasks.length - done;
  const pct = todayTasks.length ? Math.round(100 * done / todayTasks.length) : 0;
  const once = tasks.filter((task) => task.repeat === "none").map((task) => occurrence(task, task.date, data.records));
  const repeated = today ? tasks.filter((task) => task.repeat !== "none").map((task) => {
    const baseline = task.date > today ? task.date : today;
    for (let offset = 0; offset <= 31; offset++) {
      const item = tasksOnDay([task], shiftDay(baseline, offset), data.records)[0];
      if (item) return item;
    }
    return occurrence(task, task.date, data.records);
  }) : [];
  const all = [...once, ...repeated].sort((a, b) => (a.day || "9999").localeCompare(b.day || "9999") ||
    (a.start || "99:99").localeCompare(b.start || "99:99"));
  const late = [...once, ...todayTasks.filter((task) => task.repeat !== "none")].filter((task) => isLate(task, now));
  const lateKeys = new Set(late.map((task) => task.key));
  const rows = (view === "today" ? (filter === "late" ? late : todayTasks) : all).filter((task) =>
    (filter === "all" || (filter === "active" && !task.done) || (filter === "done" && task.done) || (filter === "late" && lateKeys.has(task.key))) &&
    (category === "all" || task.category === category) &&
    (task.title + " " + (task.notes || "")).toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")),
  );
  const reminders = useReminders({ today, tasks, records: data.records, now, ready: data.ready, owner: data.session?.user.id });

  function go(next, nextFilter = "all") {
    setView(next);
    setFilter(nextFilter);
    setCategory("all");
    setQuery("");
    setShowNotices(false);
    window.scrollTo({ top: 0 });
  }
  function chooseDate(date) {
    setDay(date);
    setMonth(date.slice(0, 7) + "-01");
  }
  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("planner22:theme", next);
  }
  function toggle(task) {
    const previous = data.records[task.key]?.data || {};
    data.change([[task.key, { ...previous, doneAt: task.done ? "" : today }]]);
  }
  function saveTask(values) {
    const id = editing.id || "t:" + newId();
    const prior = data.records[id]?.data;
    const doneAt = values.repeat === "none" && prior?.repeat === "none" ? prior.doneAt : "";
    if (data.change([[id, { ...values, doneAt, demo: false }]])) {
      setEditing(null);
      setMessage(prior ? "Задача обновлена" : "Задача добавлена");
    }
  }
  function editTask(task) {
    setEditing({ ...data.records[task.id].data, id: task.id });
  }
  function deleteTask() {
    if (data.change([[editing.id, null]])) {
      setEditing(null);
      setMessage("Задача удалена");
    }
  }
  function addTask(date = (view === "schedule" || view === "calendar" ? day : today), start = "") {
    if (data.ready) setEditing({ title: "", date, start, category: "personal", priority: "medium", repeat: "none", end: "", reminder: "", notes: "" });
  }
  function moveTask(task, hour) {
    const minutes = (time) => {
      const [h, m] = time.split(":").map(Number);
      return h * 60 + m;
    };
    const duration = task.start && task.end ? minutes(task.end) - minutes(task.start) : 0;
    const endMinutes = Math.min(1439, hour * 60 + duration);
    const start = String(hour).padStart(2, "0") + ":00";
    const end = endMinutes > hour * 60 ? String(Math.floor(endMinutes / 60)).padStart(2, "0") + ":" + String(endMinutes % 60).padStart(2, "0") : "";
    const previous = data.records[task.key]?.data || {};
    const edit = task.repeat === "none" ? { ...previous, start, end } : { ...previous, overrideStart: start, overrideEnd: end };
    if (data.change([[task.key, edit]])) setMessage("Время задачи изменено");
  }

  const list = <TaskList rows={rows} toggle={toggle} edit={editTask} now={now} />;
  const search = <label className="search"><Search size={17} /><input aria-label="Поиск задач" placeholder="Поиск задач" value={query} onChange={(event) => setQuery(event.target.value)} /></label>;
  const accountText = data.session?.user.email || "Личный профиль";
  const upcoming = Array.from({ length: today ? 7 : 0 }, (_, index) => shiftDay(today, index + 1))
    .flatMap((date) => tasksOnDay(tasks, date, data.records).filter((task) => !task.done)).slice(0, 3);
  const monthControls = (offset) => {
    const date = parseDay(month);
    date.setMonth(date.getMonth() + offset);
    setMonth(dateKey(date));
  };

  return <div className="shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => go("today")} aria-label="Мой Планировщик22 — главный экран">
        <span className="brand-mark"><CalendarCheck size={23} /></span>
        <span>Планировщик<span className="brand-number">22</span><small>ЛИЧНЫЙ ОРГАНАЙЗЕР</small></span>
      </button>
      <p className="nav-caption">РАБОЧАЯ ОБЛАСТЬ</p>
      <nav aria-label="Рабочая область">{nav.map(([id, label, Icon]) =>
        <button key={id} onClick={() => go(id)} aria-current={view === id ? "page" : undefined}><Icon size={19} /><span>{label}</span></button>,
      )}</nav>
      <div className="sidebar-bottom">
        <button className="side-settings" onClick={() => setAccount(true)}><Settings size={19} /> Настройки</button>
        <button className="profile" onClick={() => setAccount(true)} aria-label={accountText}>
          <span className="avatar"><UserRound size={18} /></span>
          <span><strong>{accountText}</strong><small>{data.session ? "Облачный аккаунт" : "Личное пространство"}</small></span>
          <ChevronRight size={16} className="profile-arrow" />
        </button>
      </div>
    </aside>

    <div className="workspace">
      <header className="topbar">
        <span className="breadcrumb"><span className="mobile-mark"><CalendarCheck size={19} /></span><span>Планировщик</span><ChevronRight size={14} /><strong>{nav.find(([id]) => id === view)[1]}</strong></span>
        <div className="top-actions">
          <button className="sync-status" onClick={() => setAccount(true)} title={data.status} aria-label={"Настройки · " + data.status}><Cloud size={17} /> <span>{data.status}</span></button>
          <button className="icon-button theme" onClick={toggleTheme} aria-label={theme === "light" ? "Включить тёмную тему" : "Включить светлую тему"}>{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
          <button className="icon-button notice" onClick={() => setShowNotices(!showNotices)} aria-label="Напоминания" aria-expanded={showNotices}>
            <Bell size={19} />{reminders.alerts.length > 0 && <i />}
          </button>
          {showNotices && <section className="notices panel">
            <h3>Напоминания</h3>
            {reminders.alerts.length ? reminders.alerts.map(({ task, id }) => <div key={id} className="notice-item">
              <strong>{task.title}</strong><small>{task.start} · {shortDate(task.day)}</small>
              <div><button className="link-button" onClick={() => reminders.snooze(id)}>Через 10 мин.</button><button className="link-button" onClick={() => reminders.dismiss(id)}>Закрыть</button></div>
            </div>) : <p className="muted">Нет активных напоминаний.</p>}
            <button className="link-button" onClick={async () => setMessage(await reminders.enable())}>Включить системные уведомления</button>
          </section>}
        </div>
      </header>

      <main>
        <div className="heading">
          <div>{view === "today" && <div className="eyebrow"><CalendarDays size={15} />{today && capitalize(humanDate(today, { weekday: "long", day: "numeric", month: "long" }))}</div>}
            <h1>{nav.find(([id]) => id === view)[1]}</h1>
            <p>{view === "today" ? "Задачи, расписание и прогресс на сегодня." : descriptions[view]}</p></div>
          <button className="primary" onClick={() => addTask()} disabled={!data.ready}><Plus size={19} /> Новая задача</button>
        </div>

        {data.error && <div role="alert" className="error-banner">{data.error}</div>}

        {view === "today" && <>
          <section className="hero" aria-label="Прогресс дня">
            <div className="hero-content">
              <span className="hero-label"><i /> ПРОГРЕСС ДНЯ</span>
              <h2>{pct}% <span>выполнено</span></h2>
              <p>Выполнено {done} из {todayTasks.length} задач на сегодня</p>
              <div className="progress" role="progressbar" aria-label="Прогресс дня" aria-valuenow={pct}><span style={{ width: pct + "%" }} /></div>
            </div>
            <div aria-hidden="true" className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" /><i className="orbit-dot dot-one" /><i className="orbit-dot dot-two" /><i className="orbit-dot dot-three" /><div className="art-tile back-tile" /><div className="art-tile front-tile"><CalendarCheck size={65} strokeWidth={1.35} /></div></div>
          </section>

          <section className="metrics" aria-label="Сводка">
            <Metric icon={ListTodo} color="neutral" label="На сегодня" value={todayTasks.length} onClick={() => setFilter("all")} />
            <Metric icon={Check} color="green" label="Выполнено" value={done} onClick={() => setFilter("done")} />
            <Metric icon={Clock3} color="amber" label="Осталось" value={remaining} onClick={() => setFilter("active")} />
            <Metric icon={CircleAlert} color="rose" label="Просрочено" value={late.length} onClick={() => setFilter("late")} />
          </section>

          <div className="dashboard-grid">
            <section className="panel tasks-panel">
              <div className="panel-top"><div><h2>{filter === "late" ? "Просроченные задачи" : "Задачи на сегодня"}</h2><p>Ваш список дел</p></div>{search}</div>
              <Filters filter={filter} setFilter={setFilter} />
              {list}
              <button className="link-button all-link" onClick={() => go("tasks")}>Все задачи <ArrowRight size={16} /></button>
            </section>
            <div className="dashboard-side">
              {month && <Calendar compact month={month} day={day} today={today} records={data.records} tasks={tasks} move={monthControls} select={(date) => { chooseDate(date); go("calendar"); }} />}
              <section className="panel upcoming">
                <div className="panel-top"><h2>Предстоящие</h2><button className="icon-button" aria-label="Открыть календарь" onClick={() => go("calendar")}><ArrowRight size={17} /></button></div>
                {upcoming.length ? upcoming.map((task) => <button key={task.key} onClick={() => editTask(task)} className="upcoming-row"><i className={"category-dot " + categories[task.category][1]} /><span><strong>{task.title}</strong><small>{shortDate(task.day)} {task.start && "· " + task.start}</small></span></button>) : <p className="muted">На ближайшую неделю задач нет.</p>}
              </section>
            </div>
          </div>
        </>}

        {view === "tasks" && <section className="panel tasks-panel">
          <div className="panel-top"><h2>Список задач</h2>{search}</div>
          <div className="filter-row"><Filters filter={filter} setFilter={setFilter} />
            <select aria-label="Категория" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">Все категории</option>{Object.entries(categories).map(([id, [label]]) => <option value={id} key={id}>{label}</option>)}
            </select>
          </div>{list}
        </section>}

        {view === "calendar" && month && <div className="calendar-layout">
          <Calendar month={month} day={day} today={today} records={data.records} tasks={tasks} move={monthControls} select={chooseDate} />
          <section className="panel tasks-panel">
            <div className="panel-top"><div><h2>{capitalize(humanDate(day, { weekday: "long", day: "numeric", month: "long" }))}</h2><p>Дела на выбранную дату</p></div><button className="icon-button" aria-label="Открыть расписание дня" onClick={() => go("schedule")}><ArrowRight size={18} /></button></div>
            <TaskList rows={selectedTasks} toggle={toggle} edit={editTask} now={now} />
            <button className="link-button all-link" onClick={() => addTask(day)}><Plus size={17} /> Добавить задачу</button>
          </section>
        </div>}

        {view === "schedule" && day && <Schedule day={day} today={today} select={chooseDate} records={data.records} rows={selectedTasks} moveTask={moveTask} add={addTask} edit={editTask} toggle={toggle} now={now} />}
        {view === "analytics" && today && <Analytics today={today} records={data.records} tasks={tasks} />}
      </main>
    </div>

    {editing && <TaskDialog task={editing} save={saveTask} remove={deleteTask} close={() => setEditing(null)} />}
    {account && <AccountDialog close={() => setAccount(false)} theme={theme} toggleTheme={toggleTheme} install={install}
      data={data} signIn={authClient} notify={setMessage}
      removeDemo={() => {
        const ids = Object.values(data.records).filter(({ data }) => data?.demo).map(({ id }) => [id, null]);
        if (data.change(ids)) setMessage("Примеры удалены");
      }} />}
    {(message || (reminders.alerts.length > 0 && !showNotices)) && <div className="toast" role="status">
      {message ? <><Check size={17} />{message}</> : <><Bell size={17} /><button onClick={() => setShowNotices(true)}>{reminders.alerts[0].task.title}</button></>}
    </div>}
  </div>;
}

function Metric({ icon: Icon, color, label, value, onClick }) {
  return <button className="metric panel" onClick={onClick}>
    <span className={"metric-icon " + color}><Icon size={19} /></span><ArrowDownRight size={16} className="metric-arrow" />
    <strong>{value}</strong><span>{label}</span>
  </button>;
}

function Filters({ filter, setFilter }) {
  const options = [["all", "Все"], ["active", "В работе"], ["done", "Выполнены"], ["late", "Просрочены"]];
  return <div className="filters" aria-label="Статус задачи">{options.map(([id, label]) =>
    <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>,
  )}</div>;
}
