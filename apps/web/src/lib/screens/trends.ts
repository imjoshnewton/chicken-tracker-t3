import {
  NO_VALUE,
  categoryLabel,
  formatDateOnly,
  formatMoney,
  formatPerDozen,
  type TrendStatsValues,
  type TrendsSummary,
} from "@flocknerd/shared";
import type { Tile } from "./today";

export type SpendingRow = {
  key: string;
  label: string;
  value: string;
  /** This category's share of the range's total spend (0–1). */
  ratio: number;
  tone: "warm" | "primary" | "alt";
};

const TONES = ["warm", "primary", "alt"] as const;

/**
 * Spending by category over the range: largest first (ties by label), each bar its share of the
 * total. Totals that are zero, negative or not finite are left out.
 */
export function spendingRows(rows: { category: string; total: number }[]): SpendingRow[] {
  const kept = rows
    .filter((r) => Number.isFinite(r.total) && r.total > 0)
    .map((r) => ({ key: r.category, label: categoryLabel(r.category), total: r.total }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  const sum = kept.reduce((s, r) => s + r.total, 0);
  return kept.map((r, i) => ({
    key: r.key,
    label: r.label,
    value: formatMoney(r.total, { whole: true }),
    ratio: sum > 0 ? r.total / sum : 0,
    tone: TONES[i % TONES.length]!,
  }));
}

/** The four Trends tiles. `stats.layRate` is already in percentage points. */
export function trendTiles(summary: TrendsSummary, stats: TrendStatsValues): Tile[] {
  const hasEggs = summary.total > 0;
  const best = summary.bestDay;
  return [
    {
      key: "perDozen",
      label: "Per dozen",
      value: formatPerDozen(stats.perDozen),
      sub: hasEggs
        ? `${formatMoney(stats.spent, { whole: true })} over ${stats.dozens.toFixed(1)} dozen`
        : "no eggs yet",
      variant: "hero",
    },
    {
      key: "spent",
      label: "Spent",
      value: formatMoney(stats.spent, { whole: true }),
      sub: stats.spentNote || "nothing spent",
      variant: "plain",
      valueTone: "warm",
    },
    {
      key: "layRate",
      label: "Lay rate",
      value: stats.layRate === null ? NO_VALUE : `${Math.round(stats.layRate)}%`,
      sub: "per hen a day",
      variant: "plain",
      valueTone: "primary",
    },
    {
      key: "bestDay",
      label: "Best day",
      value: best ? String(best.total) : NO_VALUE,
      sub: best ? formatDateOnly(best.date, "EEE, MMM d") : "no eggs yet",
      variant: "plain",
      valueTone: "primary",
    },
  ];
}

/** The trend chart's canvas name (`label`) and its visually hidden text equivalent (`description`). */
export function trendChartLabel(a: { label: string; value: string }): { label: string; description: string } {
  return { label: a.label, description: a.value };
}
