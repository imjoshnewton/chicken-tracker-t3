import {
  NO_VALUE,
  addDaysDateOnly,
  buildTrendBars,
  firstOfNextMonthDateOnly,
  formatDateOnly,
  formatMoney,
  formatPerDozen,
  formatTarget,
  isMonthString,
  monthOfDateOnly,
  monthStartDateOnly,
  monthTitle,
  summaryHeadline,
  topCategories,
  type DateOnly,
  type MonthSummary,
  type MonthString,
  type TrendBar,
  type TrendsWindow,
} from "@flocknerd/shared";
import type { Tile } from "./today";

/**
 * The month a summary URL names, in the monthly cron's `?month=MM&year=YYYY` form. A malformed,
 * missing or future month (against the user's `today`) is today's month.
 */
export function summaryMonthFromSearch(
  month: string | undefined,
  year: string | undefined,
  today: DateOnly,
): MonthString {
  const current = monthOfDateOnly(today);
  if (typeof month !== "string" || typeof year !== "string") return current;
  if (!/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return current;
  const m = `${year}-${month.padStart(2, "0")}`;
  if (!isMonthString(m) || m > current) return current;
  return m as MonthString;
}

export type SummaryChart = {
  bars: TrendBar[];
  targetRatio: number | null;
  fromLabel: string;
  toLabel: string;
  /** The chart canvas's accessible name. */
  label: string;
  /** Its visually hidden text equivalent. */
  description: string;
};

/**
 * "Day by day": a bar for every day of the month (days still to come are 0), the best day marked.
 * `flockName` only feeds the text equivalent (the headline's spoken line).
 */
export function summaryChart(s: MonthSummary, target: number, flockName = "Your flock"): SummaryChart {
  const from = monthStartDateOnly(s.month);
  const w: TrendsWindow = { from, to: firstOfNextMonthDateOnly(from), days: s.daysInMonth, bucketDays: 1 };
  const { bars, targetRatio } = buildTrendBars(s.daily, w, target > 0 ? target : null, s.bestDay?.date ?? null);
  let label = `Eggs per day in ${formatDateOnly(from, "MMMM yyyy")}`;
  if (target > 0) label += `, against a target of ${formatTarget(target)}`;
  return {
    bars,
    targetRatio,
    fromLabel: formatDateOnly(from, "MMM d"),
    toLabel: formatDateOnly(addDaysDateOnly(w.to, -1), "MMM d"),
    label,
    description: summaryHeadline(s, flockName, target).accessibilityLabel,
  };
}

/** `data` only when it is `month`'s: the screen never shows one month's numbers under another's title. */
export function shownSummary<S extends { month: MonthString }>(data: S | undefined, month: MonthString): S | null {
  return data !== undefined && data.month === month ? data : null;
}

/** The summary's four stat tiles. */
export function summaryTiles(s: MonthSummary): Tile[] {
  const hasEggs = s.totalEggs > 0;
  const best = s.bestDay;
  const spentNote = topCategories(s.expensesByCategory);
  return [
    {
      key: "perDozen",
      label: "Per dozen",
      value: formatPerDozen(s.perDozen),
      sub: hasEggs
        ? `${formatMoney(s.totalSpent, { whole: true })} over ${(s.totalEggs / 12).toFixed(1)} dozen`
        : "no eggs yet",
      variant: "hero",
    },
    {
      key: "bestDay",
      label: "Best day",
      value: best ? String(best.total) : NO_VALUE,
      sub: best ? formatDateOnly(best.date, "EEE, MMM d") : "no eggs yet",
      variant: "plain",
      valueTone: "primary",
    },
    {
      key: "daysLogged",
      label: "Days logged",
      value: String(s.daysLogged),
      sub: `of ${s.days}`,
      variant: "plain",
      valueTone: "primary",
    },
    {
      key: "spent",
      label: "Spent",
      value: formatMoney(s.totalSpent, { whole: true }),
      sub: spentNote || "nothing spent",
      variant: "plain",
      valueTone: "warm",
    },
  ];
}
