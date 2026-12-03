import {
  addDaysDateOnly,
  dateOnlyToLocalDate,
  formatDateOnly,
  toDateOnly,
  type DateOnly,
} from "@flocknerd/shared";

/** The web chore form's field messages, word for word. */
export const CHORE_FIELD_MESSAGES = {
  title: "Give the chore a name.",
  due: "Pick a due date and time.",
  note: "Keep the note under 255 characters.",
} as const;

export type ChoreField = keyof typeof CHORE_FIELD_MESSAGES;

/** "Today", "Tomorrow", or e.g. "Thu, Dec 10". */
export function dueDayLabel(day: DateOnly, today: DateOnly): string {
  if (day === today) return "Today";
  if (day === addDaysDateOnly(today, 1)) return "Tomorrow";
  return formatDateOnly(day, "EEE, MMM d");
}

/** `"07:00"` → `"7:00 AM"`, `"17:30"` → `"5:30 PM"`. Anything unreadable is shown as is. */
export function dueTimeLabel(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** The local instant the pickers show for a due day and time. A skipped local time moves forward. */
export function pickerValue(day: DateOnly, hhmm: string): Date {
  const d = dateOnlyToLocalDate(day);
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (m) d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The local day and `"HH:mm"` time of a picked instant. */
export function fromPicked(d: Date): { day: DateOnly; time: string } {
  return { day: toDateOnly(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
