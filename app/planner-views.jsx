import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, ListTodo, Pencil, Plus, Repeat2, TrendingUp } from "lucide-react";
import { useState } from "react";
import { capitalize, categories, humanDate, isLate, monthGrid, priorities, shiftDay, shortDate, tasksOnDay, weekdays } from "./task-model";

export function TaskList({ rows, toggle, edit, now }) {
  if (!rows.length) return <div className="empty"><ListTodo size={23} /><p>Здесь пока нет задач</p></div>;
  return <ul className="task-list">{rows.map((task) => <li key={task.key} className={task.done ? "complete" : ""}>
    <button className="task-check" role="checkbox" aria-checked={task.done} aria-label={task.title} onClick={() => toggle(task)}>{task.done && <Check size={15} strokeWidth={3} />}</button>
    <button className="task-name" onClick={() => edit(task)}><strong>{task.title}</strong>
      <span><em className={"category " + categories[task.category][1]}>{categories[task.category][0]}</em>
        {task.repeat !== "none" && <Repeat2 size={13} aria-label="Повторяется" />}
        <small className="task-date">{task.day ? shortDate(task.day) : "Без даты"}</small>
      </span></button>
    {task.start && <span className={"task-time" + (isLate(task, now) ? " late" : "")}><Clock3 size={14} />{task.start}</span>}
    <span className={"priority " + task.priority}><i />{priorities[task.priority]}</span>
    <button className="icon-button edit-button" aria-label={"Редактировать: " + task.title} onClick={() => edit(task)}><Pencil size={15} /></button>
  </li>)}</ul>;
}

export function Calendar({ compact, month, day, today, records, tasks, move, select }) {
  return <section className={"panel calendar" + (compact ? " compact" : "")}>
    <div className="panel-top">
      <div><h2>{compact ? "Календарь" : capitalize(humanDate(month, { month: "long", year: "numeric" }))}</h2>
        {compact && <p>{capitalize(humanDate(month, { month: "long", year: "numeric" }))}</p>}</div>
      <div className="date-arrows"><button className="icon-button" aria-label="Предыдущий месяц" onClick={() => move(-1)}><ChevronLeft size={17} /></button><button className="icon-button" aria-label="Следующий месяц" onClick={() => move(1)}><ChevronRight size={17} /></button></div>
    </div>
    <div className="calendar-grid">
      {weekdays.map((label) => <span key={label} className="weekday">{label}</span>)}
      {monthGrid(month).map((date) => {
        const items = tasksOnDay(tasks, date, records);
        const outside = date.slice(0, 7) !== month.slice(0, 7);
        return <button key={date} className={(outside ? "outside " : "") + (date === today ? "current " : "") + (date === day ? "selected" : "")}
          onClick={() => select(date)} aria-pressed={date === day} aria-label={humanDate(date, { day: "numeric", month: "long", year: "numeric" }) + ", задач: " + items.length}>
          <span>{Number(date.slice(8))}</span>
          {compact ? (items.length > 0 && <i className="calendar-dot" />) : items.slice(0, 2).map((item) =>
            <small key={item.key} className={"category " + categories[item.category][1]}>{item.start && item.start + " "}{item.title}</small>,
          )}
          {!compact && items.length > 2 && <small className="calendar-extra">+{items.length - 2}</small>}
        </button>;
      })}
    </div>
  </section>;
}

export function Schedule({ day, today, select, rows, moveTask, add, edit, toggle, now }) {
  const [dragging, setDragging] = useState(null);
  const unscheduled = rows.filter((task) => !task.start);
  return <section className="panel schedule">
    <div className="panel-top">
      <div><h2>{capitalize(humanDate(day, { weekday: "long", day: "numeric", month: "long" }))}</h2><p>Перетащите задачу на нужный час или измените время в её карточке.</p></div>
      <div className="date-arrows"><button className="icon-button" aria-label="Предыдущий день" onClick={() => select(shiftDay(day, -1))}><ChevronLeft size={17} /></button>
        <button className="secondary" onClick={() => select(today)}>Сегодня</button>
        <button className="icon-button" aria-label="Следующий день" onClick={() => select(shiftDay(day, 1))}><ChevronRight size={17} /></button></div>
    </div>
    {unscheduled.length > 0 && <div className="schedule-unscheduled"><h3>Без времени</h3><TaskList rows={unscheduled} edit={edit} toggle={toggle} now={now} /></div>}
    <div className="hours">
      {Array.from({ length: 24 }, (_, hour) => {
        const label = String(hour).padStart(2, "0") + ":00";
        const items = rows.filter((task) => task.start && Number(task.start.slice(0, 2)) === hour);
        return <div className={"hour" + (dragging ? " dragging" : "")} key={hour}
          onDragOver={(event) => { if (dragging) event.preventDefault(); }}
          onDrop={(event) => { event.preventDefault(); if (dragging) moveTask(dragging, hour); setDragging(null); }}>
          <time>{label}</time>
          <div>{items.map((task) => <button key={task.key} className={"schedule-item category " + categories[task.category][1]}
            draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", task.key); setDragging(task); }}
            onDragEnd={() => setDragging(null)} onClick={() => edit(task)}>
            <strong>{task.title}</strong><small>{task.start}{task.end && "–" + task.end}</small>
          </button>)}</div>
          <button className="icon-button" aria-label={"Добавить задачу на " + label} onClick={() => add(day, label)}><Plus size={17} /></button>
        </div>;
      })}
    </div>
  </section>;
}

export function Analytics({ today, records, tasks }) {
  const [period, setPeriod] = useState(7);
  const dates = Array.from({ length: period }, (_, index) => shiftDay(today, index - period + 1));
  const taskIds = new Set(tasks.map(({ id }) => id));
  const counts = new Map();
  for (const { id, data } of Object.values(records)) {
    const taskId = id.startsWith("c:") ? id.slice(2, -11) : id;
    if (data?.doneAt && taskIds.has(taskId)) counts.set(data.doneAt, (counts.get(data.doneAt) || 0) + 1);
  }
  const total = dates.reduce((sum, date) => sum + (counts.get(date) || 0), 0);
  const max = Math.max(0, ...dates.map((date) => counts.get(date) || 0));
  const bestDays = max ? dates.filter((date) => counts.get(date) === max) : [];
  return <>
    <section className="metrics analytics-metrics">
      <div className="metric panel"><span className="metric-icon green"><Check size={19} /></span><strong>{total}</strong><span>Выполнено за период</span></div>
      <div className="metric panel"><span className="metric-icon neutral"><TrendingUp size={19} /></span><strong>{(total / period).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}</strong><span>В среднем за день</span></div>
      <div className="metric panel"><span className="metric-icon amber"><CalendarDays size={19} /></span><strong>{bestDays.length ? max : "—"}</strong><span>{bestDays.length ? "Рекорд: " + bestDays.map(shortDate).join(", ") : "Самые продуктивные дни"}</span></div>
    </section>
    <section className="panel chart-panel">
      <div className="panel-top"><div><h2>Выполненные задачи</h2><p>{shortDate(dates[0])} — {shortDate(today)}</p></div>
        <div className="filters"><button aria-pressed={period === 7} onClick={() => setPeriod(7)}>Неделя</button><button aria-pressed={period === 30} onClick={() => setPeriod(30)}>Месяц</button></div></div>
      <div className="chart" aria-label="График выполненных задач">{dates.map((date, index) => {
        const value = counts.get(date) || 0;
        return <div className="chart-column" key={date} title={shortDate(date) + " — " + value}><div className="chart-track"><div className="chart-bar" style={{ height: (max ? (value / max) * 100 : 0) + "%" }} /></div>
          <small>{(period === 7 || index % 5 === 0 || date === today) ? Number(date.slice(8)) : ""}</small></div>;
      })}</div>
    </section>
  </>;
}
