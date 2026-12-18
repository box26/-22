export const categories = {
  work: ["Работа", "blue"], personal: ["Личное", "violet"], home: ["Дом", "amber"],
  health: ["Здоровье", "green"], study: ["Учёба", "pink"],
};
export const priorities = { high: "Высокий", medium: "Средний", low: "Низкий" };
export const repeats = { none: "Без повтора", daily: "Каждый день", weekdays: "По будням", weekly: "Каждую неделю", monthly: "Каждый месяц" };
export const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export const dateKey = (date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0"),
].join("-");
export const parseDay = (day) => new Date(day + "T12:00:00");
export const humanDate = (day, options) => day ? parseDay(day).toLocaleDateString("ru-RU", options) : "Без даты";
export const shortDate = (day) => humanDate(day, { day: "numeric", month: "short" });
export const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);
export const todayKey = () => dateKey(new Date());
export const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),
  (part) => part.toString(16).padStart(8, "0")).join("");

export function shiftDay(day, offset) {
  const date = parseDay(day);
  date.setDate(date.getDate() + offset);
  return dateKey(date);
}

export function monthGrid(day) {
  const month = day.slice(0, 7) + "-01";
  const weekday = (parseDay(month).getDay() + 6) % 7;
  const count = new Date(parseDay(month).getFullYear(), parseDay(month).getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((weekday + count) / 7) * 7 }, (_, index) => shiftDay(month, index - weekday));
}

function isOccurrence(task, day) {
  if (task.date === day) return task.repeat !== "weekdays" || [1, 2, 3, 4, 5].includes(parseDay(day).getDay());
  if (!task.date || task.date > day || task.repeat === "none") return false;
  const current = parseDay(day);
  const initial = parseDay(task.date);
  if (task.repeat === "daily") return true;
  if (task.repeat === "weekdays") return current.getDay() >= 1 && current.getDay() <= 5;
  if (task.repeat === "weekly") return current.getDay() === initial.getDay();
  const monthEnd = new Date(current.getFullYear(), current.getMonth() + 1, 0).getDate();
  return current.getDate() === Math.min(initial.getDate(), monthEnd);
}

export function recordsToTasks(records) {
  return Object.values(records).flatMap(({ id, data }) => id.startsWith("t:") && data ? [{
    ...data,
    id,
    category: Object.hasOwn(categories, data.category) ? data.category : "personal",
    priority: Object.hasOwn(priorities, data.priority) ? data.priority : "medium",
    repeat: Object.hasOwn(repeats, data.repeat) ? data.repeat : "none",
  }] : []);
}

export const occurrenceId = (task, day) => task.repeat === "none" ? task.id : "c:" + task.id + ":" + day;

export function occurrence(task, day, records) {
  const id = occurrenceId(task, day);
  const state = records[id]?.data;
  return {
    ...task, key: id, day, start: state?.overrideStart ?? task.start,
    end: state?.overrideEnd ?? task.end, done: Boolean(state?.doneAt), doneAt: state?.doneAt,
  };
}

export function tasksOnDay(tasks, day, records) {
  return tasks.filter((task) => isOccurrence(task, day)).map((task) => occurrence(task, day, records))
    .sort((a, b) => (a.start || "99:99").localeCompare(b.start || "99:99"));
}

export function isLate(task, now) {
  return !task.done && task.day && new Date(task.day + "T" + (task.end || task.start || "23:59")).valueOf() < now;
}

export function nextStamp(previous = "") {
  const clock = Math.max(Date.now(), (Number(previous.split("-")[0]) || 0) + 1);
  return String(clock).padStart(13, "0") + "-" + newId();
}

export function demoRecords(today) {
  const entries = [
    ["Спланировать неделю", "work", "medium", 0, "08:30", "09:00", true],
    ["Подготовить отчёт по проекту", "work", "high", 0, "10:30", "11:30"],
    ["Записаться к стоматологу", "health", "medium", 0, "13:00", "13:30"],
    ["Купить продукты", "home", "low", 0, "18:00", "18:30"],
    ["Прочитать главу книги", "personal", "low", 0, "20:00", "20:30", true],
    ["Отправить документы", "work", "high", -1, "", ""],
    ["Забрать заказ", "personal", "medium", 2, "17:00", "17:30"],
    ["Разобрать заметки", "study", "low", 4, "", ""],
    ["Составить список покупок", "home", "low", -2, "", "", true],
    ["Проверить расписание", "study", "medium", -3, "", "", true],
    ["Отправить письмо", "work", "low", -3, "", "", true],
    ["Запланировать тренировку", "health", "low", -5, "", "", true],
  ];
  return Object.fromEntries(entries.map(([title, category, priority, offset, start, end, done], index) => {
    const id = "t:demo-" + index;
    const date = shiftDay(today, offset);
    return [id, { id, stamp: nextStamp(), data: {
      title, category, priority, date, start, end, repeat: "none", reminder: "", notes: "",
      doneAt: done ? date : "", demo: true,
    } }];
  }));
}
