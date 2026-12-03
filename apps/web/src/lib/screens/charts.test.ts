import { describe, expect, test } from "bun:test";
import type { TrendBar, WeekBar } from "@flocknerd/shared";
import {
  CHART_VARS,
  chartColorsFrom,
  overlayOps,
  trendChartModel,
  weekChartModel,
  type ChartColors,
  type Geometry,
} from "./charts";

const lightColors: ChartColors = chartColorsFrom((v) => (v === "--hs-sage" ? "132 168 163" : "1 2 3"));
const darkColors: ChartColors = chartColorsFrom(() => "9 8 7");

function weekBars(pendingLast: boolean): WeekBar[] {
  const values = [4, 5, 3, 6, 5, 4, 2];
  return values.map((value, i) => ({
    date: `2026-11-${String(27 + i).padStart(2, "0")}` as WeekBar["date"],
    dayLetter: "X",
    value,
    heightRatio: value / 6,
    isToday: i === 6,
    pending: pendingLast && i === 6,
  }));
}

function trendBars(bestAt: number | null): TrendBar[] {
  return [3, 6, 4].map((value, i) => ({
    start: "2026-12-01" as TrendBar["start"],
    end: "2026-12-01" as TrendBar["end"],
    value,
    heightRatio: value / 6,
    best: i === bestAt,
  }));
}

const geometry = (n: number): Geometry => ({
  top: 0,
  bottom: 120,
  bars: Array.from({ length: n }, (_, i) => ({ x: 20 + i * 40, width: 30, top: 0 })),
});

describe("chartColorsFrom", () => {
  test("channels become rgb()", () => {
    expect(lightColors.bar).toBe("rgb(132 168 163)");
    expect(lightColors.axis).toBe("rgb(1 2 3)");
  });
  test("reads exactly the mapped variables", () => {
    const seen: string[] = [];
    chartColorsFrom((v) => {
      seen.push(v);
      return " 1 2 3 ";
    });
    expect(seen.sort()).toEqual(Object.values(CHART_VARS).sort());
    expect(CHART_VARS).toEqual({
      bar: "--hs-sage",
      best: "--hs-chart-highlight",
      pending: "--hs-warm",
      target: "--hs-warm",
      value: "--hs-text",
      valueToday: "--hs-warm-text",
      axis: "--hs-text-muted",
    });
  });
  test("an empty value throws", () => {
    expect(() => chartColorsFrom((v) => (v === "--hs-warm" ? "" : "1 2 3"))).toThrow();
    expect(() => chartColorsFrom(() => "  ")).toThrow();
  });
});

describe("weekChartModel", () => {
  test("pending today", () => {
    const bars = weekBars(true);
    const m = weekChartModel(bars);
    expect(m.pendingIndex).toBe(6);
    expect(m.valueTones[6]).toBe("valueToday");
    expect(m.valueTones.slice(0, 6).every((t) => t === "value")).toBe(true);
    expect(m.heights).toEqual(bars.map((b) => b.heightRatio));
    expect(m.labels).toHaveLength(7);
    expect(m.labels[6]).toBe("Today");
    expect(m.values).toEqual(bars.map((b) => String(b.value)));
  });
  test("logged today has no pending bar", () => {
    expect(weekChartModel(weekBars(false)).pendingIndex).toBeNull();
  });
});

describe("trendChartModel", () => {
  test("keeps the target and finds the best bar", () => {
    const bars = trendBars(1);
    const m = trendChartModel(bars, 0.5);
    expect(m.targetRatio).toBe(0.5);
    expect(m.bestIndex).toBe(1);
    expect(m.heights).toEqual(bars.map((b) => b.heightRatio));
  });
  test("no best bar, no target", () => {
    const m = trendChartModel(trendBars(null), null);
    expect(m.bestIndex).toBeNull();
    expect(m.targetRatio).toBeNull();
  });
});

describe("overlayOps", () => {
  test("week: a value per bar and a dashed outline for the pending bar", () => {
    const model = weekChartModel(weekBars(true));
    const ops = overlayOps({ kind: "week", model, colors: lightColors }, geometry(7));
    const texts = ops.filter((o) => o.op === "text");
    expect(texts.map((t) => (t.op === "text" ? t.text : ""))).toEqual(["4", "5", "3", "6", "5", "4", "2"]);
    expect(texts.slice(0, 6).every((t) => t.color === lightColors.value)).toBe(true);
    expect(texts[6]!.color).toBe(lightColors.valueToday);
    const rects = ops.filter((o) => o.op === "dashedRect");
    expect(rects).toHaveLength(1);
    const rect = rects[0]!;
    if (rect.op !== "dashedRect") throw new Error("expected a rect");
    const h = model.heights[6]!;
    expect(rect.y).toBeCloseTo(120 - 120 * h);
    expect(rect.y + rect.h).toBeCloseTo(120);
    expect(rect.x).toBe(20 + 6 * 40 - 15);
    expect(rect.w).toBe(30);
    expect(rect.color).toBe(lightColors.pending);
  });

  test("week: values sit in one row above the plot area", () => {
    const ops = overlayOps({ kind: "week", model: weekChartModel(weekBars(true)), colors: lightColors }, { ...geometry(7), top: 30 });
    const ys = new Set(ops.filter((o) => o.op === "text").map((o) => (o.op === "text" ? o.y : NaN)));
    expect([...ys]).toEqual([24]);
  });

  test("week: an unlogged zero still shows a 4 px outline", () => {
    const bars = weekBars(true).map((b, i) => (i === 6 ? { ...b, value: 0, heightRatio: 0 } : b));
    const rect = overlayOps({ kind: "week", model: weekChartModel(bars), colors: lightColors }, geometry(7)).find(
      (o) => o.op === "dashedRect",
    );
    expect(rect).toMatchObject({ y: 116, h: 4 });
  });

  test("week: once today is logged the outline goes", () => {
    const ops = overlayOps({ kind: "week", model: weekChartModel(weekBars(false)), colors: lightColors }, geometry(7));
    expect(ops.some((o) => o.op === "dashedRect")).toBe(false);
    expect(ops.filter((o) => o.op === "text")).toHaveLength(7);
  });

  test("week: new colours reach every op", () => {
    const ops = overlayOps({ kind: "week", model: weekChartModel(weekBars(true)), colors: darkColors }, geometry(7));
    expect(ops.length).toBe(8);
    for (const o of ops) expect(o.color).toBe("rgb(9 8 7)");
  });

  test("trend: a dashed target line", () => {
    const ops = overlayOps({ kind: "trend", model: trendChartModel(trendBars(1), 0.5), colors: lightColors }, geometry(3));
    // Spans from the first bar's left edge to the last bar's right edge.
    expect(ops).toEqual([{ op: "dashedLine", x1: 5, x2: 115, y: 60, color: lightColors.target }]);
  });

  test("trend: no target, no line", () => {
    const ops = overlayOps({ kind: "trend", model: trendChartModel(trendBars(1), null), colors: lightColors }, geometry(3));
    expect(ops).toEqual([]);
  });
});
