"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, CircleAlert, Clock3, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import type { TaskPriority, TaskStatus } from "@/lib/tasks";

type Task = {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueAt: string | null;
  reminderAt: string | null;
  createdAt: string;
  updatedAt: string;
};
type TaskForm = Pick<Task, "title" | "description" | "priority" | "dueAt" | "reminderAt">;
type TaskFilter = "ALL" | "ACTIVE" | "TODAY" | "OVERDUE" | "DONE";

let tasksMemoryCache: Task[] | null = null;

function asLocalInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Oral", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const part = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}

function localDay(value: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Oral", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
}

function dateLabel(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Oral", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function taskIsOverdue(task: Task) {
  return task.status !== "DONE" && Boolean(task.dueAt && new Date(task.dueAt).getTime() < Date.now());
}

async function readError(response: Response) {
  const data = await response.json().catch(() => null) as { error?: string } | null;
  return data?.error ?? "Не удалось выполнить действие";
}

const blankForm: TaskForm = { title: "", description: "", priority: "NORMAL", dueAt: null, reminderAt: null };

export function Tasks() {
  const [tasks, setTasks] = useState<Task[]>(() => tasksMemoryCache ?? []);
  const [loading, setLoading] = useState(() => tasksMemoryCache === null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TaskFilter>("ACTIVE");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);

  useEffect(() => {
    if (tasksMemoryCache) {
      setTasks(tasksMemoryCache);
      setLoading(false);
      return;
    }
    let active = true;
    fetch("/api/tasks", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error(await readError(response));
      return response.json() as Promise<Task[]>;
    }).then((data) => { tasksMemoryCache = data; if (active) setTasks(data); }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Не удалось загрузить задачи");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const counts = useMemo(() => {
    const now = new Date();
    const today = localDay(now);
    return {
      ALL: tasks.length,
      ACTIVE: tasks.filter((task) => task.status !== "DONE").length,
      TODAY: tasks.filter((task) => task.status !== "DONE" && task.dueAt && localDay(new Date(task.dueAt)) === today).length,
      OVERDUE: tasks.filter(taskIsOverdue).length,
      DONE: tasks.filter((task) => task.status === "DONE").length,
    };
  }, [tasks]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("ru");
    return tasks.filter((task) => {
      const matchesQuery = !needle || `${task.title} ${task.description ?? ""}`.toLocaleLowerCase("ru").includes(needle);
      const matchesFilter = filter === "ALL" || (filter === "ACTIVE" ? task.status !== "DONE" : filter === "DONE" ? task.status === "DONE" : filter === "TODAY" ? task.status !== "DONE" && Boolean(task.dueAt && localDay(new Date(task.dueAt)) === localDay(new Date())) : taskIsOverdue(task));
      return matchesQuery && matchesFilter;
    }).sort((a, b) => {
      if (a.status === "DONE" && b.status !== "DONE") return 1;
      if (b.status === "DONE" && a.status !== "DONE") return -1;
      const rank = { URGENT: 0, IMPORTANT: 1, NORMAL: 2 };
      return rank[a.priority] - rank[b.priority] || (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999");
    });
  }, [filter, query, tasks]);

  function openCreate() { setEditing(null); setError(null); setFormOpen(true); }
  function openEdit(task: Task) { setEditing(task); setError(null); setFormOpen(true); }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const body = {
      title: String(data.get("title") ?? ""),
      description: String(data.get("description") ?? ""),
      priority: String(data.get("priority") ?? "NORMAL"),
      dueAt: String(data.get("dueAt") ?? ""),
      reminderAt: String(data.get("reminderAt") ?? ""),
    };
    const response = await fetch(editing ? `/api/tasks/${editing.id}` : "/api/tasks", { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) { setError(await readError(response)); setSaving(false); return; }
    const saved = await response.json() as Task;
    const nextTasks = editing
      ? (tasksMemoryCache ?? tasks).map((task) => task.id === saved.id ? saved : task)
      : [saved, ...(tasksMemoryCache ?? tasks)];
    tasksMemoryCache = nextTasks;
    setTasks(nextTasks);
    setFormOpen(false); setEditing(null); setSaving(false);
  }

  async function changeStatus(task: Task, status: TaskStatus) {
    setError(null);
    const response = await fetch(`/api/tasks/${task.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    if (!response.ok) { setError(await readError(response)); return; }
    const saved = await response.json() as Task;
    const nextTasks = (tasksMemoryCache ?? tasks).map((item) => item.id === saved.id ? saved : item);
    tasksMemoryCache = nextTasks;
    setTasks(nextTasks);
  }

  async function removeTask(task: Task) {
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return;
    const response = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (!response.ok) { setError(await readError(response)); return; }
    const nextTasks = (tasksMemoryCache ?? tasks).filter((item) => item.id !== task.id);
    tasksMemoryCache = nextTasks;
    setTasks(nextTasks);
  }

  const filters: [TaskFilter, string][] = [["ALL", "Все"], ["ACTIVE", "Активные"], ["TODAY", "На сегодня"], ["OVERDUE", "Просрочены"], ["DONE", "Выполненные"]];

  return <section className="tasks-workspace">
    <div className="page-intro tasks-intro">
      <div><span className="eyebrow">ЛИЧНЫЙ ПЛАН · SCLAD</span><h2>Мои задачи</h2><p>Поручения, сроки и напоминания в одном месте.</p></div>
      <button className="primary" onClick={openCreate}><Plus /> Новая задача</button>
    </div>
    <div className="task-toolbar">
      <label className="search search-large"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти задачу или описание" /></label>
      <div className="task-filters">{filters.map(([key, label]) => <button key={key} className={filter === key ? "active" : ""} onClick={() => setFilter(key)}>{label}<span>{counts[key]}</span></button>)}</div>
    </div>
    {error && <p className="catalog-error" role="alert">{error}</p>}
    <div className="task-list" aria-live="polite">
      {loading ? <div className="task-empty">Загружаю задачи…</div> : filtered.length ? filtered.map((task) => {
        const overdue = taskIsOverdue(task);
        return <article key={task.id} className={`task-card priority-${task.priority.toLowerCase()} ${overdue ? "is-overdue" : ""} ${task.status === "DONE" ? "is-done" : ""}`}>
          <div className="task-check">{task.status === "DONE" ? <Check /> : <span />}</div>
          <div className="task-main"><div className="task-title-line"><h3>{task.title}</h3><span className={`task-priority ${task.priority.toLowerCase()}`}>{task.priority === "URGENT" ? "Срочно" : task.priority === "IMPORTANT" ? "Важно" : "Обычная"}</span></div>
            {task.description && <p>{task.description}</p>}
            <div className="task-meta">{task.dueAt && <span className={overdue ? "overdue" : ""}><Clock3 /> {overdue ? "Просрочена · " : "Срок · "}{dateLabel(task.dueAt)}</span>}{task.reminderAt && <span><CalendarClock /> Напомнить · {dateLabel(task.reminderAt)}</span>}<span className="task-status-label">{task.status === "NEW" ? "Новая" : task.status === "IN_PROGRESS" ? "В работе" : "Выполнена"}</span></div>
          </div>
          <div className="task-actions">{task.status !== "DONE" ? <>{task.status === "NEW" && <button title="В работу" aria-label="Перевести в работу" onClick={() => changeStatus(task, "IN_PROGRESS")}><Clock3 /></button>}<button className="complete" title="Выполнено" aria-label="Отметить выполненной" onClick={() => changeStatus(task, "DONE")}><Check /></button></> : <button title="Вернуть в активные" aria-label="Вернуть в активные" onClick={() => changeStatus(task, "NEW")}><RotateCcw /></button>}<button title="Изменить" aria-label="Изменить задачу" onClick={() => openEdit(task)}><Pencil /></button><button className="delete" title="Удалить" aria-label="Удалить задачу" onClick={() => removeTask(task)}><Trash2 /></button></div>
        </article>;
      }) : <div className="task-empty"><span><Check /></span><b>{query ? "Ничего не найдено" : "Здесь пока нет задач"}</b><small>{query ? "Измените поисковый запрос." : "Добавьте первое поручение — оно останется в вашем личном списке."}</small>{!query && <button className="secondary" onClick={openCreate}><Plus /> Создать задачу</button>}</div>}
    </div>
    <p className="task-timezone-note"><CircleAlert /> Напоминания проверяются сервером ежедневно около 08:00 по времени Казахстана; на бесплатном Vercel время запуска может сдвигаться.</p>
    {formOpen && <div className="modal-backdrop task-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}><form className="modal task-form" onSubmit={saveTask} onClick={(event) => event.stopPropagation()}>
      <div className="modal-head"><div><span className="eyebrow">ЛИЧНЫЕ ПОРУЧЕНИЯ</span><h2>{editing ? "Изменить задачу" : "Новая задача"}</h2><p>Коротко запишите поручение и задайте срок, если он нужен.</p></div><button type="button" className="icon-btn" aria-label="Закрыть" onClick={() => setFormOpen(false)}><X /></button></div>
      <div className="task-form-body"><label>Название задачи<input name="title" required maxLength={200} autoFocus defaultValue={editing?.title ?? ""} placeholder="Например, проверить замечания по письму" /></label><label>Описание<textarea name="description" maxLength={5000} defaultValue={editing?.description ?? ""} placeholder="Дополнительные детали — необязательно" rows={3} /></label><div className="task-form-grid"><label>Приоритет<select name="priority" defaultValue={editing?.priority ?? "NORMAL"}><option value="NORMAL">Обычная</option><option value="IMPORTANT">Важная</option><option value="URGENT">Срочная</option></select></label><label>Срок<input type="datetime-local" name="dueAt" defaultValue={asLocalInput(editing?.dueAt ?? null)} /></label><label>Напомнить<input type="datetime-local" name="reminderAt" defaultValue={asLocalInput(editing?.reminderAt ?? null)} /><small>Уведомление появится при следующем ежедневном запуске расписания.</small></label></div></div>
      <div className="task-form-footer"><button type="button" className="secondary" onClick={() => setFormOpen(false)}>Отмена</button><button type="submit" className="primary" disabled={saving}>{saving ? "Сохраняю…" : editing ? "Сохранить" : "Добавить задачу"}</button></div>
    </form></div>}
  </section>;
}
