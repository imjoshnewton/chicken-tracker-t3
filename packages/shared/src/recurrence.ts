import { recurrenceOptions } from "./constants";
import { utcTimestamp, utcTimestampToDate } from "./date-only";

/** How a chore repeats. `""` is Never (older rows may store `"never"`, which reads as `""`). */
export type Recurrence = "" | "daily" | "weekly" | "monthly" | "yearly";

const RECURRING = ["daily", "weekly", "monthly", "yearly"] as const;

/** The four stored values pass through; anything else (`"never"`, `null`, `"Daily"`…) is Never. */
export function normalizeRecurrence(raw: string | null | undefined): Recurrence {
  return (RECURRING as readonly string[]).includes(raw ?? "") ? (raw as Recurrence) : "";
}

export function isRecurring(raw: string | null | undefined): boolean {
  return normalizeRecurrence(raw) !== "";
}

/** `recurrenceOptions` in order, with Never stored as `""`. */
export const RECURRENCE_CHOICES: readonly { label: string; value: Recurrence }[] =
  recurrenceOptions.map((o) => ({ label: o.label, value: normalizeRecurrence(o.value) }));

function daysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** `date` moved `steps` days, weeks, months or years in UTC fields: the day clamped to the target month's
 * length and the UTC time of day kept. Steps are taken from `date` itself, so clamps never accumulate. */
function stepFrom(date: Date, recurrence: Exclude<Recurrence, "">, steps: number): Date {
  let year = date.getUTCFullYear();
  let month = date.getUTCMonth();
  let day = date.getUTCDate();
  switch (recurrence) {
    case "daily":
      day += steps;
      break;
    case "weekly":
      day += 7 * steps;
      break;
    case "monthly":
      month += steps;
      break;
    case "yearly":
      year += steps;
      break;
  }
  if (recurrence === "monthly" || recurrence === "yearly") {
    // Normalise the month overflow first, then clamp the day into it.
    const first = new Date(Date.UTC(year, month, 1));
    year = first.getUTCFullYear();
    month = first.getUTCMonth();
    day = Math.min(day, daysInUtcMonth(year, month));
  }
  return new Date(
    Date.UTC(
      year,
      month,
      day,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

function readDue(stored: string): Date {
  const date = utcTimestampToDate(stored);
  if (!date) throw new Error(`Unreadable due date: ${stored}`);
  return date;
}

/**
 * The next due date of a chore stored with UTC timestamp `stored`: one day, week, month or year
 * later in UTC fields, the day clamped to the target month's length (Jan 31 + 1 month = Feb 28/29),
 * the UTC time of day kept. Throws when `stored` is not a readable timestamp.
 */
export function nextDueTimestamp(stored: string, recurrence: Exclude<Recurrence, "">): string {
  return utcTimestamp(stepFrom(readDue(stored), recurrence, 1));
}

/**
 * The due date of the occurrence that follows a chore completed at `now`: the first time on the chore's
 * schedule (stepped from `stored`) that is after `now`, and at least one step after `stored`. A chore
 * overdue by several periods catches up to its schedule instead of coming back overdue. Throws when
 * `stored` is not a readable timestamp.
 */
export function nextDueAfter(stored: string, recurrence: Exclude<Recurrence, "">, now: Date): string {
  const date = readDue(stored);
  const nowMs = now.getTime();
  let steps = 1;
  if (nowMs > date.getTime()) {
    // Start just short of now, then walk forward; the estimate never overshoots the first step after now.
    const days = (nowMs - date.getTime()) / 86_400_000;
    const estimate =
      recurrence === "daily"
        ? days
        : recurrence === "weekly"
          ? days / 7
          : recurrence === "monthly"
            ? (now.getUTCFullYear() - date.getUTCFullYear()) * 12 + (now.getUTCMonth() - date.getUTCMonth()) - 1
            : now.getUTCFullYear() - date.getUTCFullYear() - 1;
    steps = Math.max(1, Math.floor(estimate));
  }
  let next = stepFrom(date, recurrence, steps);
  while (next.getTime() <= nowMs) {
    steps += 1;
    next = stepFrom(date, recurrence, steps);
  }
  return utcTimestamp(next);
}
