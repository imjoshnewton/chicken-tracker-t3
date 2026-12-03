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

/**
 * The next due date of a chore stored with UTC timestamp `stored`: one day, week, month or year
 * later in UTC fields, the day clamped to the target month's length (Jan 31 + 1 month = Feb 28/29),
 * the UTC time of day kept. Throws when `stored` is not a readable timestamp.
 */
export function nextDueTimestamp(stored: string, recurrence: Exclude<Recurrence, "">): string {
  const date = utcTimestampToDate(stored);
  if (!date) throw new Error(`Unreadable due date: ${stored}`);

  let year = date.getUTCFullYear();
  let month = date.getUTCMonth();
  let day = date.getUTCDate();
  switch (recurrence) {
    case "daily":
      day += 1;
      break;
    case "weekly":
      day += 7;
      break;
    case "monthly":
      month += 1;
      break;
    case "yearly":
      year += 1;
      break;
  }
  if (recurrence === "monthly" || recurrence === "yearly") {
    // Normalise the month overflow first, then clamp the day into it.
    const first = new Date(Date.UTC(year, month, 1));
    year = first.getUTCFullYear();
    month = first.getUTCMonth();
    day = Math.min(day, daysInUtcMonth(year, month));
  }

  const next = new Date(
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
  return utcTimestamp(next);
}
