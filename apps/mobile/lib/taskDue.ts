import { dateOnlyToLocalDate, toDateOnly, utcTimestampToDate, type DateOnly } from "@flocknerd/shared";

/**
 * The due date to send when a task is saved with `pickedDay` as its due day. `original` is the task's stored
 * UTC timestamp string. An unchanged day sends the original instant back as it came (so a title-only edit
 * doesn't move it); a new day keeps the original local time of day. Without a readable original, local midnight.
 */
export function nextDueDate(original: string | null | undefined, pickedDay: DateOnly): Date {
  const before = original ? utcTimestampToDate(original) : null;
  if (!before) return dateOnlyToLocalDate(pickedDay);
  if (toDateOnly(before) === pickedDay) return before;
  const next = dateOnlyToLocalDate(pickedDay);
  next.setHours(before.getHours(), before.getMinutes(), before.getSeconds(), before.getMilliseconds());
  return next;
}
