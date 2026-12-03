import {
  addDaysDateOnly,
  dateOnlyToLocalDate,
  isDateOnly,
  toDateOnly,
  utcTimestampToDate,
  type DateOnly,
} from "../date-only";
import { TASK_TEXT_MAX } from "../limits";
import { normalizeRecurrence, type Recurrence } from "../recurrence";

export type ChoreFormState = {
  title: string;
  recurrence: Recurrence;
  dueDay: DateOnly;
  /** `"HH:mm"`, local. */
  dueTime: string;
  note: string;
};

export type ChoreInput = { title: string; description: string; dueDate: Date; recurrence: Recurrence };

/** A task as the chore form edits it; `dueDate` is the stored UTC timestamp string. */
export type EditableTask = {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  recurrence: string;
  status: string;
  completed: boolean | null;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** A new chore: due tomorrow (local) at 7:00, never repeats. */
export function newChoreForm(now: Date): ChoreFormState {
  return { title: "", recurrence: "", dueDay: addDaysDateOnly(toDateOnly(now), 1), dueTime: "07:00", note: "" };
}

/** The form for an existing chore: the local day and time of its stored due instant. */
export function choreFormFromTask(t: EditableTask): ChoreFormState {
  const due = utcTimestampToDate(t.dueDate);
  return {
    title: t.title,
    recurrence: normalizeRecurrence(t.recurrence),
    dueDay: due ? toDateOnly(due) : "",
    dueTime: due ? `${pad(due.getHours())}:${pad(due.getMinutes())}` : "",
    note: t.description ?? "",
  };
}

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function choreSubmission(
  s: ChoreFormState,
): { ok: true; input: ChoreInput } | { ok: false; error: "title" | "note" | "due" } {
  const title = s.title.trim();
  if (!title || title.length > TASK_TEXT_MAX) return { ok: false, error: "title" };
  const time = timePattern.exec(s.dueTime);
  if (!time || !isDateOnly(s.dueDay)) return { ok: false, error: "due" };
  const description = s.note.trim();
  if (description.length > TASK_TEXT_MAX) return { ok: false, error: "note" };

  const dueDate = dateOnlyToLocalDate(s.dueDay);
  dueDate.setHours(Number(time[1]), Number(time[2]), 0, 0);
  return { ok: true, input: { title, description, dueDate, recurrence: normalizeRecurrence(s.recurrence) } };
}

/**
 * The `updateTask` action input for an edit. `status` and `completed` are carried from the task
 * unchanged; the service never writes completion from an edit.
 */
export function choreUpdateInput(
  task: EditableTask,
  input: ChoreInput,
): ChoreInput & { id: string; status: string; completed: boolean } {
  return { ...input, id: task.id, status: task.status, completed: task.completed ?? false };
}
