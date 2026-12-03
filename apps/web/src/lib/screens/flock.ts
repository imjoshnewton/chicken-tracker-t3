import {
  addDaysDateOnly,
  flockBreedRows,
  flockTypeOptions,
  formatPerDay,
  layRate,
  NO_VALUE,
  recurringChores,
  toDateOnly,
  utcTimestampToDate,
  type FlockBreed,
  type MonthString,
} from "@flocknerd/shared";
import { format } from "date-fns";

export type FlockBreedTableRow = {
  id: string;
  label: string;
  initials: string;
  imageUrl: string | null;
  tone: "warm" | "primary" | "action";
  hens: string;
  perDay: string;
  layRate: string;
  editLabel: string;
  breed: FlockBreed;
};

/**
 * The Breeds table: `flockBreedRows`' rows (same order, deleted breeds left out) with eggs a day and lay rate over
 * `days`. Both are `NO_VALUE` while the rates aren't there (never a guessed 0); lay rate is `NO_VALUE` for 0 hens.
 */
export function flockBreedTable(
  breeds: FlockBreed[],
  rates: { breedId: string | null; total: number }[] | null,
  days: number,
): FlockBreedTableRow[] {
  const safeDays = days > 0 ? days : 1;
  return flockBreedRows(breeds, rates, days).map((row) => {
    const count = row.breed.count;
    let perDay = NO_VALUE;
    let rate = NO_VALUE;
    if (rates !== null) {
      const eggs = rates.filter((r) => r.breedId === row.id).reduce((sum, r) => sum + r.total, 0);
      const avg = eggs / safeDays;
      perDay = formatPerDay(avg);
      const pct = layRate(avg, count);
      rate = pct === null ? NO_VALUE : `${pct}%`;
    }
    return {
      id: row.id,
      label: row.label,
      initials: row.initials,
      imageUrl: row.imageUrl,
      tone: row.tone,
      hens: String(count),
      perDay,
      layRate: rate,
      editLabel: `Edit ${row.label}`,
      breed: row.breed,
    };
  });
}

export type ChoreScheduleRow = { id: string; title: string; recurrence: string; next: string; overdue: boolean };

/** The next due time of one chore, against the local day of `now`. */
function nextLabel(dueDate: string | null, now: Date): { next: string; overdue: boolean } {
  const due = dueDate ? utcTimestampToDate(dueDate) : null;
  if (!due) return { next: "No due date", overdue: false };
  const today = toDateOnly(now);
  const day = toDateOnly(due);
  if (day === today) return { next: `Next: today, ${format(due, "h:mm a")}`, overdue: false };
  if (day === addDaysDateOnly(today, 1)) return { next: `Next: tomorrow, ${format(due, "h:mm a")}`, overdue: false };
  const sameYear = due.getFullYear() === now.getFullYear();
  const date = format(due, sameYear ? "EEE, MMM d" : "EEE, MMM d, yyyy");
  if (day < today) return { next: `Overdue since ${date}`, overdue: true };
  return { next: `Next: ${date}`, overdue: false };
}

/** The Recurring chores card: `recurringChores` order and labels, with when each is next due. */
export function choreSchedule(
  tasks: { id: string; title: string; recurrence: string | null; completed: boolean; dueDate: string | null }[],
  now: Date,
): ChoreScheduleRow[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return recurringChores(tasks).map((c) => ({
    id: c.id,
    title: c.title,
    recurrence: c.recurrenceLabel,
    ...nextLabel(byId.get(c.id)?.dueDate ?? null, now),
  }));
}

/** The About card: the trimmed description (null when blank) and the type's label (null when none). */
export function flockAbout(f: { description: string | null; type: string | null }): {
  description: string | null;
  typeLabel: string | null;
} {
  const description = f.description?.trim() ? f.description.trim() : null;
  const type = f.type?.trim() ?? "";
  const typeLabel =
    type === "" ? null : (flockTypeOptions.find((o) => o.value === type)?.label ?? type.charAt(0).toUpperCase() + type.slice(1));
  return { description, typeLabel };
}

/** The monthly summary for `m`, in the format the monthly cron's notification links use. */
export function summaryHref(flockId: string, m: MonthString): string {
  const [year, month] = m.split("-");
  return `/app/flocks/${flockId}/summary?month=${month}&year=${year}`;
}
