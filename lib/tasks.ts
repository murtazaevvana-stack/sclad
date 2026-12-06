export const TASK_TIME_ZONE = "Asia/Oral";

export type TaskPriority = "NORMAL" | "IMPORTANT" | "URGENT";
export type TaskStatus = "NEW" | "IN_PROGRESS" | "DONE";

const priorities = new Set<TaskPriority>(["NORMAL", "IMPORTANT", "URGENT"]);
const statuses = new Set<TaskStatus>(["NEW", "IN_PROGRESS", "DONE"]);

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function parseLocalDateTime(value: unknown) {
  const input = text(value);
  if (!input) return { ok: true as const, value: null };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input))
    return { ok: false as const };
  const [datePart, timePart] = input.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const localAsUtc = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    localAsUtc.getUTCFullYear() !== year ||
    localAsUtc.getUTCMonth() !== month - 1 ||
    localAsUtc.getUTCDate() !== day ||
    hour > 23 || minute > 59
  ) return { ok: false as const };
  return { ok: true as const, value: new Date(localAsUtc.getTime() - 5 * 60 * 60 * 1000) };
}

export function parseTaskInput(value: unknown, partial = false) {
  if (!value || typeof value !== "object")
    return { ok: false as const, error: "Некорректные данные задачи" };
  const body = value as Record<string, unknown>;
  const title = text(body.title);
  const description = text(body.description);
  const priority = text(body.priority) as TaskPriority;
  const status = text(body.status) as TaskStatus;
  const dueAt = parseLocalDateTime(body.dueAt);
  const reminderAt = parseLocalDateTime(body.reminderAt);

  if ((!partial || "title" in body) && (!title || title.length > 200))
    return { ok: false as const, error: "Название: от 1 до 200 символов" };
  if ("description" in body && description.length > 5000)
    return { ok: false as const, error: "Описание не должно превышать 5000 символов" };
  if ("priority" in body && !priorities.has(priority))
    return { ok: false as const, error: "Выберите корректный приоритет" };
  if ("status" in body && !statuses.has(status))
    return { ok: false as const, error: "Выберите корректный статус" };
  if ("dueAt" in body && !dueAt.ok)
    return { ok: false as const, error: "Проверьте срок задачи" };
  if ("reminderAt" in body && !reminderAt.ok)
    return { ok: false as const, error: "Проверьте дату напоминания" };
  if (
    dueAt.ok && reminderAt.ok && dueAt.value && reminderAt.value &&
    reminderAt.value.getTime() > dueAt.value.getTime()
  )
    return { ok: false as const, error: "Напоминание должно быть не позже срока задачи" };

  return {
    ok: true as const,
    data: {
      ...("title" in body || !partial ? { title } : {}),
      ...( "description" in body || !partial ? { description: description || null } : {}),
      ...( "priority" in body || !partial ? { priority: priority || "NORMAL" as const } : {}),
      ...( "status" in body ? { status } : {}),
      ...( "dueAt" in body || !partial ? { dueAt: dueAt.ok ? dueAt.value : null } : {}),
      ...( "reminderAt" in body || !partial ? { reminderAt: reminderAt.ok ? reminderAt.value : null } : {}),
    },
  };
}

export function toTaskDateInput(value: Date | null) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TASK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

export function getTaskLocalDay(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TASK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
