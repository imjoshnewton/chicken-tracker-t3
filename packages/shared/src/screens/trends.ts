import { addDaysDateOnly, compareDateOnly, formatDateOnly, type DateOnly } from "../date-only";
import { averagePerDay, layRate, perDozen } from "../stats";
import type { DayRow } from "./today";
import { categoryLabel, formatPerDay, formatTarget } from "./money";

export type TrendsRange = "7d" | "30d" | "90d" | "1y";

export const TRENDS_RANGE_OPTIONS: { value: TrendsRange; label: string; accessibilityLabel: string }[] = [
  { value: "7d", label: "7d", accessibilityLabel: "7 days" },
  { value: "30d", label: "30d", accessibilityLabel: "30 days" },
  { value: "90d", label: "90d", accessibilityLabel: "90 days" },
  { value: "1y", label: "1y", accessibilityLabel: "1 year" },
];

export type TrendsWindow = { from: DateOnly; to: DateOnly; days: number; bucketDays: number };

const RANGE_SPEC: Record<TrendsRange, { days: number; bucketDays: number }> = {
  "7d": { days: 7, bucketDays: 1 },
  "30d": { days: 30, bucketDays: 1 },
  "90d": { days: 90, bucketDays: 3 },
  "1y": { days: 365, bucketDays: 7 },
};

export function trendsWindow(range: TrendsRange, today: DateOnly): TrendsWindow {
  const { days, bucketDays } = RANGE_SPEC[range];
  const to = addDaysDateOnly(today, 1);
  return { from: addDaysDateOnly(to, -days), to, days, bucketDays };
}

function inWindow(date: DateOnly, w: TrendsWindow): boolean {
  return compareDateOnly(date, w.from) >= 0 && compareDateOnly(date, w.to) < 0;
}

function daySums(rows: DayRow[], w: TrendsWindow): Map<DateOnly, number> {
  const sums = new Map<DateOnly, number>();
  for (const r of rows) {
    if (inWindow(r.date, w)) sums.set(r.date, (sums.get(r.date) ?? 0) + r.total);
  }
  return sums;
}

export type TrendsSummary = {
  total: number;
  avgPerDay: number;
  bestDay: { date: DateOnly; total: number } | null;
};

export function trendsSummary(rows: DayRow[], w: TrendsWindow): TrendsSummary {
  const sums = daySums(rows, w);
  let total = 0;
  let best: { date: DateOnly; total: number } | null = null;
  for (const [date, t] of sums) {
    total += t;
    if (t > 0 && (best === null || t > best.total || (t === best.total && compareDateOnly(date, best.date) > 0))) {
      best = { date, total: t };
    }
  }
  return { total, avgPerDay: averagePerDay(total, w.days), bestDay: best };
}

export type TrendBar = { start: DateOnly; end: DateOnly; value: number; heightRatio: number; best: boolean };

export function buildTrendBars(
  rows: DayRow[],
  w: TrendsWindow,
  target: number | null,
  best: DateOnly | null,
): { bars: TrendBar[]; targetRatio: number | null } {
  const sums = daySums(rows, w);
  const count = Math.ceil(w.days / w.bucketDays);
  const raw: { start: DateOnly; end: DateOnly; value: number; best: boolean }[] = [];
  const last = addDaysDateOnly(w.to, -1);
  for (let i = 0; i < count; i++) {
    const end = addDaysDateOnly(last, -i * w.bucketDays);
    const idealStart = addDaysDateOnly(end, -(w.bucketDays - 1));
    const start = compareDateOnly(idealStart, w.from) < 0 ? w.from : idealStart;
    const length = Math.min(w.bucketDays, w.days - i * w.bucketDays);
    let sum = 0;
    let holdsBest = false;
    for (let d = 0; d < length; d++) {
      const date = addDaysDateOnly(start, d);
      sum += sums.get(date) ?? 0;
      if (best !== null && date === best) holdsBest = true;
    }
    raw.push({ start, end, value: sum / length, best: holdsBest });
  }
  raw.reverse();
  const t = target !== null && target > 0 ? target : 0;
  const scale = Math.max(t, ...raw.map(b => b.value), 1) * 1.1;
  return {
    bars: raw.map(b => ({ ...b, heightRatio: b.value / scale })),
    targetRatio: t > 0 ? t / scale : null,
  };
}

const RANGE_PHRASE: Record<TrendsRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
  "1y": "year",
};

export function trendChartA11y(
  range: TrendsRange,
  s: TrendsSummary,
  target: number | null,
): { label: string; value: string } {
  let label = `Eggs per day for the last ${RANGE_PHRASE[range]}`;
  if (target !== null && target > 0) label += `, against a target of ${formatTarget(target)}`;
  let value = `${s.total} eggs, ${formatPerDay(s.avgPerDay)} a day`;
  if (s.bestDay) value += `, best day ${s.bestDay.total} on ${formatDateOnly(s.bestDay.date, "MMMM d")}`;
  return { label, value };
}

export type BreedInfo = { id: string; label: string; count: number; averageProduction: number; deleted: boolean };

export type BreedRateRow = {
  key: string;
  label: string;
  /** The breed's name ("Unattributed" for eggs with no known breed). */
  name: string;
  /** Hens of that breed; null for Unattributed. */
  count: number | null;
  perDay: number;
  ratio: number;
  tone: "warm" | "primary" | "alt" | "unattributed";
};

const TONES = ["warm", "primary", "alt"] as const;

export function breedRateRows(
  rates: { breedId: string | null; total: number }[],
  breeds: BreedInfo[],
  days: number,
): BreedRateRow[] {
  const known = new Set(breeds.map(b => b.id));
  const eggs = new Map<string, number>();
  let unattributed = 0;
  for (const r of rates) {
    if (r.breedId !== null && known.has(r.breedId)) eggs.set(r.breedId, (eggs.get(r.breedId) ?? 0) + r.total);
    else unattributed += r.total;
  }
  const safeDays = days > 0 ? days : 1;
  const items: { key: string; label: string; name: string; count: number; perDay: number; capacity: number }[] = [];
  for (const b of breeds) {
    const total = eggs.get(b.id) ?? 0;
    if (b.deleted && total <= 0) continue;
    items.push({
      key: b.id,
      label: `${b.label} · ${b.count}`,
      name: b.label,
      count: b.count,
      perDay: total / safeDays,
      capacity: b.count * b.averageProduction,
    });
  }
  const unattributedRow =
    unattributed > 0 ? { key: "unattributed", label: "Unattributed", perDay: unattributed / safeDays, capacity: 0 } : null;
  const scale = Math.max(0, ...items.map(i => Math.max(i.perDay, i.capacity)), unattributedRow?.perDay ?? 0);
  const ratioOf = (v: number) => (scale > 0 ? Math.min(1, Math.max(0, v / scale)) : 0);
  const sorted = items.map((it, index) => ({ it, index })).sort((a, b) => b.it.perDay - a.it.perDay || a.index - b.index);
  const rows: BreedRateRow[] = sorted.map(({ it }, i) => ({
    key: it.key,
    label: it.label,
    name: it.name,
    count: it.count,
    perDay: it.perDay,
    ratio: ratioOf(it.perDay),
    tone: TONES[i % TONES.length]!,
  }));
  if (unattributedRow) {
    rows.push({
      key: unattributedRow.key,
      label: unattributedRow.label,
      name: unattributedRow.label,
      count: null,
      perDay: unattributedRow.perDay,
      ratio: ratioOf(unattributedRow.perDay),
      tone: "unattributed",
    });
  }
  return rows;
}

export function topCategories(rows: { category: string; total: number }[], n = 2): string {
  return [...rows]
    .sort((a, b) => b.total - a.total)
    .slice(0, n)
    .map(r => categoryLabel(r.category).toLowerCase())
    .join(", ");
}

/** One breed row read as a single accessibility element: "Rhode Island Red, 6 hens, 3.4 eggs a day". */
export function breedRateA11yLabel(row: BreedRateRow): string {
  const hens = row.count === null ? "" : `, ${row.count} ${row.count === 1 ? "hen" : "hens"}`;
  return `${row.name}${hens}, ${formatPerDay(row.perDay)} eggs a day`;
}

export type TrendStatsValues = {
  perDozen: number | null;
  dozens: number;
  spent: number;
  spentNote: string;
  layRate: number | null;
};

/** The three Trends stats from the range's summary, its expenses by category and the flock's hens. */
export function trendStats(
  summary: TrendsSummary,
  expenses: { category: string; total: number }[],
  birds: number,
): TrendStatsValues {
  const spent = expenses.reduce((sum, e) => sum + (Number.isFinite(e.total) ? e.total : 0), 0);
  return {
    perDozen: perDozen(spent, summary.total),
    dozens: summary.total / 12,
    spent,
    spentNote: topCategories(expenses.filter(e => e.total > 0)),
    layRate: layRate(summary.avgPerDay, birds),
  };
}

/** Chart footer labels: the window's first and last day; month and year for a year. */
export function trendsAxisLabels(range: TrendsRange, w: TrendsWindow): { fromLabel: string; toLabel: string } {
  const pattern = range === "1y" ? "MMM yyyy" : "MMM d";
  return { fromLabel: formatDateOnly(w.from, pattern), toLabel: formatDateOnly(addDaysDateOnly(w.to, -1), pattern) };
}

export function bestDayLabel(s: TrendsSummary): string {
  return s.bestDay ? `Best day: ${s.bestDay.total} on ${formatDateOnly(s.bestDay.date, "MMM d")}` : "No eggs logged";
}
