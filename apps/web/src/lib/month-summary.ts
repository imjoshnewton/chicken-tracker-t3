import {
  addDaysDateOnly,
  addMonthsToMonth,
  averagePerDay,
  daysInMonthOf,
  monthOfDateOnly,
  monthStartDateOnly,
  perDozen,
  type DateOnly,
  type MonthString,
} from "@flocknerd/shared";

export type MonthSummary = {
  month: MonthString;
  from: DateOnly;
  to: DateOnly;
  days: number;
  daysInMonth: number;
  totalEggs: number;
  avgPerDay: number;
  daysLogged: number;
  bestDay: { date: DateOnly; total: number } | null;
  daily: { date: DateOnly; total: number }[];
  breedTotals: { breedId: string | null; total: number }[];
  expensesByCategory: { category: string; total: number }[];
  totalSpent: number;
  perDozen: number | null;
};

/** `[first of month, first of next month)`, or `[first of month, today + 1)` for the month in progress. */
export function monthRange(month: MonthString, today: DateOnly): { from: DateOnly; to: DateOnly } {
  const from = monthStartDateOnly(month);
  const to =
    month === monthOfDateOnly(today)
      ? addDaysDateOnly(today, 1)
      : monthStartDateOnly(addMonthsToMonth(month, 1));
  return { from, to };
}

export function summarizeMonth(
  month: MonthString,
  today: DateOnly,
  reads: {
    daily: { date: string; total: number }[];
    breeds: { breedId: string | null; total: number }[];
    categories: { category: string; total: number }[];
  },
): MonthSummary {
  const { from, to } = monthRange(month, today);
  const daysInMonth = daysInMonthOf(month);
  const days = month === monthOfDateOnly(today) ? Number(today.slice(8, 10)) : daysInMonth;

  const daily = reads.daily
    .map((d) => ({ date: d.date, total: d.total }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const totalEggs = daily.reduce((sum, d) => sum + d.total, 0);

  let bestDay: MonthSummary["bestDay"] = null;
  for (const d of daily) {
    if (d.total > 0 && (!bestDay || d.total >= bestDay.total)) bestDay = { date: d.date, total: d.total };
  }

  const expensesByCategory = [...reads.categories].sort((a, b) => b.total - a.total);
  const totalSpent = expensesByCategory.reduce((sum, c) => sum + c.total, 0);

  return {
    month,
    from,
    to,
    days,
    daysInMonth,
    totalEggs,
    avgPerDay: averagePerDay(totalEggs, days),
    daysLogged: new Set(daily.map((d) => d.date)).size,
    bestDay,
    daily,
    breedTotals: reads.breeds,
    expensesByCategory,
    totalSpent,
    perDozen: perDozen(totalSpent, totalEggs),
  };
}
