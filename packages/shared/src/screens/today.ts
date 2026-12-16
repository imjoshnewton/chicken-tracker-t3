import { addDaysDateOnly, formatDateOnly, utcTimestampToDateOnly, type DateOnly } from "../date-only";
import { percentOfTarget } from "../stats";

export type DayRow = { date: DateOnly; total: number };
export type DayTotal = { date: DateOnly; total: number; hasLogs: boolean };

export function buildDailySeries(rows: DayRow[], today: DateOnly, days: number): DayTotal[] {
  const sums = new Map<DateOnly, number>();
  for (const r of rows) sums.set(r.date, (sums.get(r.date) ?? 0) + r.total);
  const out: DayTotal[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDaysDateOnly(today, -i);
    const has = sums.has(date);
    out.push({ date, total: has ? sums.get(date)! : 0, hasLogs: has });
  }
  return out;
}

export function sevenDayAverage(series8: DayTotal[]): number {
  const prev = series8.slice(-8, -1);
  if (prev.length === 0) return 0;
  return prev.reduce((s, d) => s + d.total, 0) / 7;
}

export function prefillCount(series8: DayTotal[]): number {
  const avg = Math.round(sevenDayAverage(series8));
  if (avg > 0) return avg;
  const yesterday = series8[series8.length - 2];
  return yesterday && yesterday.total > 0 ? yesterday.total : 0;
}

export type WeekBar = {
  date: DateOnly;
  dayLetter: string;
  value: number;
  heightRatio: number;
  isToday: boolean;
  pending: boolean;
};

export function buildWeekChart(series8: DayTotal[], todayCount: number, target: number): WeekBar[] {
  const last = series8.slice(-7);
  const raw = last.map((d, i) => {
    const isToday = i === last.length - 1;
    const pending = isToday && !d.hasLogs;
    return { d, isToday, pending, value: pending ? todayCount : d.total };
  });
  const scale = Math.max(target, ...raw.map(r => r.value), 1);
  return raw.map(r => ({
    date: r.d.date,
    dayLetter: formatDateOnly(r.d.date, "EEEEE"),
    value: r.value,
    heightRatio: Math.min(1, Math.max(0, r.value / scale)),
    isToday: r.isToday,
    pending: r.pending,
  }));
}

/** `targets` aligns with the 7 shown days; a missing entry counts as 0. */
export function weekPercent(series8: DayTotal[], targets: number[]): number | null {
  const shown = series8.slice(-7);
  const sum = shown.reduce((s, d) => s + (d.hasLogs ? d.total : 0), 0);
  const targetSum = Array.from({ length: 7 }, (_, i) => targets[i] ?? 0).reduce((s, t) => s + t, 0);
  return percentOfTarget(sum / 7, targetSum / 7);
}

/** The series with today's row replaced by the total the hero shows (saved or held), so card and hero agree. */
export function withTodayTotal(series8: DayTotal[], total: number, hasLogs: boolean): DayTotal[] {
  if (series8.length === 0) return series8;
  const last = series8[series8.length - 1]!;
  return [...series8.slice(0, -1), { ...last, total, hasLogs }];
}

/** Accessibility value for the whole week chart: `Monday: 3, Tuesday: 4 ... , 85% of breed target`. */
export function weekChartValue(bars: WeekBar[], percent: number | null): string {
  const days = bars.map(b => `${formatDateOnly(b.date, "EEEE")}: ${b.value}${b.pending ? " (not logged yet)" : ""}`);
  if (percent !== null) days.push(`${percent}% of breed target`);
  return days.join(", ");
}

export type ChoreTask = {
  id: string;
  title: string;
  dueDate: string;
  recurrence: string | null;
  completed: boolean | null;
  completedAt: string | null;
};
export type ChoreItem = { task: ChoreTask; state: "overdue" | "due" | "done"; meta: string };

const recurrenceLabels: Record<string, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" };

export function choresForToday(tasks: ChoreTask[], today: DateOnly): ChoreItem[] {
  const open: { task: ChoreTask; day: DateOnly }[] = [];
  const done: ChoreTask[] = [];
  for (const task of tasks) {
    if (task.completed) {
      if (task.completedAt && utcTimestampToDateOnly(task.completedAt) === today) done.push(task);
      continue;
    }
    const day = utcTimestampToDateOnly(task.dueDate);
    if (day && day <= today) open.push({ task, day });
  }
  const byDue = (a: { task: ChoreTask; day: DateOnly }, b: { task: ChoreTask; day: DateOnly }) =>
    a.day === b.day ? a.task.dueDate.localeCompare(b.task.dueDate) : a.day < b.day ? -1 : 1;
  const overdue = open.filter(o => o.day < today).sort(byDue);
  const due = open.filter(o => o.day === today).sort(byDue);
  return [
    ...overdue.map(o => ({ task: o.task, state: "overdue" as const, meta: "Overdue" })),
    ...due.map(o => ({
      task: o.task,
      state: "due" as const,
      meta: recurrenceLabels[(o.task.recurrence ?? "").toLowerCase()] ?? "Today",
    })),
    ...done.map(task => ({ task, state: "done" as const, meta: "Done" })),
  ];
}

/**
 * A react-query `predicate` matching every query except the tRPC query whose input is exactly `input` (shallow,
 * same keys). Used to invalidate the other ranges of a procedure after one range was just fetched.
 */
export function notQueryFor(input: Record<string, unknown>) {
  const keys = Object.keys(input);
  return (query: { queryKey: readonly unknown[] }): boolean => {
    const queryInput = (query.queryKey[1] as { input?: unknown } | undefined)?.input;
    if (!queryInput || typeof queryInput !== "object") return true;
    const other = queryInput as Record<string, unknown>;
    const otherKeys = Object.keys(other);
    const same = otherKeys.length === keys.length && keys.every((k) => other[k] === input[k]);
    return !same;
  };
}
