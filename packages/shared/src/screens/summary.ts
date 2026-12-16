import {
  addMonthsToMonth,
  formatDateOnly,
  isMonthString,
  monthOfDateOnly,
  monthStartDateOnly,
  type DateOnly,
  type MonthString,
} from "../date-only";
import { averageTarget } from "../season";
import { percentOfTarget } from "../stats";
import { categoryLabel, formatMoney, formatPerDay, formatPerDozen, formatTarget, NO_VALUE } from "./money";
import { breedRateRows, type BreedInfo, type BreedRateRow } from "./trends";

/** The server's `stats.getMonthSummary` shape (the mobile tsconfig can't resolve web types). */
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

/** A valid month no later than today's, else today's month. */
export function summaryMonthParam(param: string | string[] | undefined, today: DateOnly): MonthString {
  const current = monthOfDateOnly(today);
  const value = Array.isArray(param) ? param[0] : param;
  if (typeof value !== "string" || !isMonthString(value) || value > current) return current;
  return value;
}

export function monthTitle(m: MonthString): string {
  return formatDateOnly(monthStartDateOnly(m), "MMMM yyyy");
}

type StepperSide = { month: MonthString; label: string; accessibilityLabel: string };

export function monthStepper(m: MonthString, today: DateOnly): { prev: StepperSide; next: StepperSide | null } {
  const side = (month: MonthString, word: "Previous" | "Next"): StepperSide => ({
    month,
    label: formatDateOnly(monthStartDateOnly(month), "MMM"),
    accessibilityLabel: `${word} month, ${monthTitle(month)}`,
  });
  return {
    prev: side(addMonthsToMonth(m, -1), "Previous"),
    next: m === monthOfDateOnly(today) ? null : side(addMonthsToMonth(m, 1), "Next"),
  };
}

function rateLine(s: MonthSummary, target: number): string {
  let line = `${formatPerDay(s.avgPerDay)} a day`;
  if (target > 0) {
    const pct = percentOfTarget(s.avgPerDay, target);
    if (pct !== null) line += `, ${pct}% of the breed target of ${formatTarget(target)}`;
  }
  return line;
}

export function summaryHeadline(
  s: MonthSummary,
  flockName: string,
  target: number,
): { caption: string; total: string; line: string; accessibilityLabel: string } {
  const total = String(s.totalEggs);
  const line = rateLine(s, target);
  return {
    caption: `${flockName} laid`,
    total,
    line,
    accessibilityLabel: `${flockName} laid ${total} eggs in ${monthTitle(s.month)}, ${line}`,
  };
}

export function summaryStripItems(s: MonthSummary): { label: string; value: string; tone?: "action" }[] {
  return [
    { label: "Best day", value: s.bestDay ? String(s.bestDay.total) : NO_VALUE },
    { label: "Days logged", value: `${s.daysLogged} of ${s.days}` },
    { label: "Per dozen", value: formatPerDozen(s.perDozen), tone: "action" },
  ];
}

/**
 * The month's mean seasonal target over the days the summary covers: its `[from, to)` range, the
 * same days `avgPerDay` divides by (the whole month for a past month, 1st..today for the current one).
 */
export function summaryAverageTarget(
  summary: Pick<MonthSummary, "from" | "to">,
  breeds: { count: number; averageProduction: number }[],
  latitude: number,
): number {
  return averageTarget(breeds, summary.from, summary.to, latitude);
}

export type SpendingRow = {
  key: string;
  label: string;
  value: string;
  ratio: number;
  tone: "warm" | "warmSoft";
  accessibilityLabel: string;
};

export function spendingRows(s: MonthSummary): SpendingRow[] {
  return s.expensesByCategory.map((e, i) => {
    const label = categoryLabel(e.category);
    const value = formatMoney(e.total, { whole: true });
    const ratio = s.totalSpent > 0 ? Math.min(1, Math.max(0, e.total / s.totalSpent)) : 0;
    return {
      key: e.category,
      label,
      value,
      ratio,
      tone: i % 2 === 0 ? "warm" : "warmSoft",
      accessibilityLabel: `${label}, ${value}`,
    };
  });
}

export function spendingTotal(s: MonthSummary): string {
  return `${formatMoney(s.totalSpent, { whole: true })} total`;
}

export function summaryBreedRows(s: MonthSummary, breeds: BreedInfo[]): BreedRateRow[] {
  return breedRateRows(s.breedTotals, breeds, s.days);
}

export function summaryShareText(s: MonthSummary, flockName: string, target: number): string {
  const head = `${flockName}, ${monthTitle(s.month)}:`;
  let text: string;
  if (s.totalEggs > 0) {
    const best = s.bestDay ? ` Best day: ${s.bestDay.total} eggs on ${formatDateOnly(s.bestDay.date, "MMM d")}.` : "";
    const pct = target > 0 ? percentOfTarget(s.avgPerDay, target) : null;
    const against = pct !== null ? ` (${pct}% of the breed target of ${formatTarget(target)})` : "";
    text = `${head} ${s.totalEggs} eggs, ${formatPerDay(s.avgPerDay)} a day${against}.${best} ${s.daysLogged} of ${s.days} days logged.`;
  } else {
    text = `${head} no eggs logged.`;
  }
  if (s.totalSpent > 0) {
    text += ` Spent ${formatMoney(s.totalSpent, { whole: true })}`;
    if (s.perDozen !== null) text += `, ${formatPerDozen(s.perDozen)} per dozen`;
    text += ".";
  }
  return text;
}
