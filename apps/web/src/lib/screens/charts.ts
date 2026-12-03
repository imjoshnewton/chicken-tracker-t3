import { formatDateOnly, type TrendBar, type WeekBar } from "@flocknerd/shared";

/**
 * Pure chart logic for the Homestead bar charts: colours from the `hs-*` variables, the models
 * fed to Chart.js, and the overlay draw list. No Chart.js import, so it runs under `bun test`.
 */

export type ChartColors = {
  bar: string;
  best: string;
  pending: string;
  target: string;
  value: string;
  valueToday: string;
  axis: string;
};

export const CHART_VARS: Record<keyof ChartColors, string> = {
  bar: "--hs-sage",
  best: "--hs-chart-highlight",
  pending: "--hs-warm",
  target: "--hs-warm",
  value: "--hs-text",
  valueToday: "--hs-warm-text",
  axis: "--hs-text-muted",
};

/** Reads each variable's channels (`"56 89 104"`) and returns `rgb(56 89 104)`. */
export function chartColorsFrom(read: (cssVar: string) => string): ChartColors {
  const out = {} as ChartColors;
  for (const key of Object.keys(CHART_VARS) as (keyof ChartColors)[]) {
    const name = CHART_VARS[key];
    const channels = read(name).trim();
    if (!channels) throw new Error(`chartColorsFrom: ${name} is empty`);
    out[key] = `rgb(${channels})`;
  }
  return out;
}

export type WeekChartModel = {
  labels: string[];
  heights: number[];
  values: string[];
  pendingIndex: number | null;
  valueTones: ("value" | "valueToday")[];
};

/** Heights are the shared ratios (y axis 0–1), so bar sizes match mobile exactly. */
export function weekChartModel(bars: WeekBar[]): WeekChartModel {
  const pending = bars.findIndex((b) => b.pending);
  return {
    labels: bars.map((b) => (b.isToday ? "Today" : formatDateOnly(b.date, "EEE"))),
    heights: bars.map((b) => b.heightRatio),
    values: bars.map((b) => String(b.value)),
    pendingIndex: pending === -1 ? null : pending,
    valueTones: bars.map((b) => (b.isToday ? "valueToday" : "value")),
  };
}

export type TrendChartModel = {
  heights: number[];
  bestIndex: number | null;
  targetRatio: number | null;
};

export function trendChartModel(bars: TrendBar[], targetRatio: number | null): TrendChartModel {
  const best = bars.findIndex((b) => b.best);
  return {
    heights: bars.map((b) => b.heightRatio),
    bestIndex: best === -1 ? null : best,
    targetRatio,
  };
}

export type OverlayOptions =
  | { kind: "week"; model: WeekChartModel; colors: ChartColors }
  | { kind: "trend"; model: TrendChartModel; colors: ChartColors };

export type Geometry = {
  top: number;
  bottom: number;
  bars: { x: number; width: number; top: number }[];
};

export type OverlayOp =
  | { op: "dashedRect"; x: number; y: number; w: number; h: number; color: string }
  | { op: "dashedLine"; x1: number; x2: number; y: number; color: string }
  | { op: "text"; x: number; y: number; text: string; color: string };

/** Gap between the row of week values and the top of the plot area (the mockup's 6 px). */
export const VALUE_GAP = 6;

/** The pending bar's outline never shrinks below this, so an unlogged zero still shows (as on mobile). */
export const PENDING_MIN_HEIGHT = 4;

/**
 * What the overlay draws for these options and this layout: week values in a row above the
 * bars (each centred over its bar, as in the mockup and on mobile) and the pending bar's dashed
 * outline; the trend target line. Text `y` is the text's bottom edge.
 */
export function overlayOps(o: OverlayOptions, g: Geometry): OverlayOp[] {
  const span = g.bottom - g.top;
  const yAt = (ratio: number) => g.bottom - span * ratio;
  const ops: OverlayOp[] = [];

  if (o.kind === "week") {
    const m = o.model;
    if (m.pendingIndex !== null) {
      const bar = g.bars[m.pendingIndex];
      const height = m.heights[m.pendingIndex];
      if (bar && height !== undefined) {
        const y = Math.min(yAt(height), g.bottom - PENDING_MIN_HEIGHT);
        ops.push({
          op: "dashedRect",
          x: bar.x - bar.width / 2,
          y,
          w: bar.width,
          h: g.bottom - y,
          color: o.colors.pending,
        });
      }
    }
    g.bars.forEach((bar, i) => {
      const text = m.values[i];
      if (text === undefined) return;
      ops.push({
        op: "text",
        x: bar.x,
        y: g.top - VALUE_GAP,
        text,
        color: m.valueTones[i] === "valueToday" ? o.colors.valueToday : o.colors.value,
      });
    });
    return ops;
  }

  const { targetRatio } = o.model;
  const first = g.bars[0];
  const last = g.bars[g.bars.length - 1];
  if (targetRatio !== null && first && last) {
    ops.push({
      op: "dashedLine",
      x1: first.x - first.width / 2,
      x2: last.x + last.width / 2,
      y: yAt(targetRatio),
      color: o.colors.target,
    });
  }
  return ops;
}
