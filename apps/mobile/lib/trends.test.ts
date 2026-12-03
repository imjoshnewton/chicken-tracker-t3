import { describe, expect, it } from "bun:test";
import {
  bestDayLabel,
  breedRateA11yLabel,
  breedRateRows,
  buildTrendBars,
  trendStats,
  trendsAxisLabels,
  topCategories,
  trendChartA11y,
  trendsSummary,
  trendsWindow,
  TRENDS_RANGE_OPTIONS,
  type BreedInfo,
} from "./trends";

describe("TRENDS_RANGE_OPTIONS", () => {
  it("lists the four ranges", () => {
    expect(TRENDS_RANGE_OPTIONS).toEqual([
      { value: "7d", label: "7d", accessibilityLabel: "7 days" },
      { value: "30d", label: "30d", accessibilityLabel: "30 days" },
      { value: "90d", label: "90d", accessibilityLabel: "90 days" },
      { value: "1y", label: "1y", accessibilityLabel: "1 year" },
    ]);
  });
});

describe("trendsWindow", () => {
  it("30d includes today", () => {
    expect(trendsWindow("30d", "2026-11-30")).toEqual({ from: "2026-11-01", to: "2026-12-01", days: 30, bucketDays: 1 });
  });
  it("1y starts on Jan 1 on Dec 31", () => {
    const w = trendsWindow("1y", "2026-12-31");
    expect(w.from).toBe("2026-01-01");
    expect(w.to).toBe("2027-01-01");
    expect(w.days).toBe(365);
    expect(w.bucketDays).toBe(7);
  });
  it("90d buckets by 3", () => {
    expect(trendsWindow("90d", "2026-12-02")).toMatchObject({ days: 90, bucketDays: 3 });
  });
  it("7d across a DST change has 7 days", () => {
    for (const today of ["2026-03-10", "2026-04-07", "2026-09-29", "2026-11-04"]) {
      const w = trendsWindow("7d", today);
      expect(w.days).toBe(7);
      expect(buildTrendBars([], w, null, null).bars.length).toBe(7);
    }
  });
});

const w30 = trendsWindow("30d", "2026-11-30");

describe("trendsSummary", () => {
  it("ignores rows outside the window", () => {
    const s = trendsSummary(
      [
        { date: "2026-10-31", total: 99 },
        { date: "2026-11-01", total: 3 },
        { date: "2026-11-30", total: 6 },
        { date: "2026-12-01", total: 50 },
      ],
      w30,
    );
    expect(s.total).toBe(9);
    expect(s.avgPerDay).toBeCloseTo(0.3);
    expect(s.bestDay).toEqual({ date: "2026-11-30", total: 6 });
  });
  it("tie goes to the later day", () => {
    const s = trendsSummary([{ date: "2026-11-10", total: 13 }, { date: "2026-11-20", total: 13 }], w30);
    expect(s.bestDay).toEqual({ date: "2026-11-20", total: 13 });
  });
  it("sums rows of the same day", () => {
    const s = trendsSummary([{ date: "2026-11-10", total: 4 }, { date: "2026-11-10", total: 5 }], w30);
    expect(s.bestDay).toEqual({ date: "2026-11-10", total: 9 });
  });
  it("all zero has no best day", () => {
    const s = trendsSummary([{ date: "2026-11-10", total: 0 }], w30);
    expect(s).toEqual({ total: 0, avgPerDay: 0, bestDay: null });
    expect(trendsSummary([], w30).bestDay).toBeNull();
  });
});

describe("buildTrendBars", () => {
  it("30d gives 30 daily bars, oldest first", () => {
    const { bars } = buildTrendBars([], w30, null, null);
    expect(bars.length).toBe(30);
    expect(bars[0]!.start).toBe("2026-11-01");
    expect(bars[29]!.end).toBe("2026-11-30");
  });
  it("90d gives 30 bars of 3 days averaged", () => {
    const w = trendsWindow("90d", "2026-12-02");
    const { bars } = buildTrendBars(
      [{ date: "2026-12-02", total: 3 }, { date: "2026-12-01", total: 6 }, { date: "2026-11-30", total: 0 }],
      w,
      null,
      null,
    );
    expect(bars.length).toBe(30);
    expect(bars[29]).toMatchObject({ start: "2026-11-30", end: "2026-12-02", value: 3 });
    expect(bars[28]!.end).toBe("2026-11-29");
  });
  it("1y gives 53 bars, the first covering one day", () => {
    const w = trendsWindow("1y", "2026-12-31");
    const { bars } = buildTrendBars([{ date: "2026-01-01", total: 5 }], w, null, null);
    expect(bars.length).toBe(53);
    expect(bars[0]).toMatchObject({ start: "2026-01-01", end: "2026-01-01", value: 5 });
    expect(bars[1]).toMatchObject({ start: "2026-01-02", end: "2026-01-08" });
    expect(bars[52]!.end).toBe("2026-12-31");
  });
  it("target line and best bar", () => {
    const rows = [{ date: "2026-11-15", total: 13 }, { date: "2026-11-16", total: 5 }];
    const { bars, targetRatio } = buildTrendBars(rows, w30, 12, "2026-11-15");
    expect(targetRatio).toBeCloseTo(12 / 14.3);
    const best = bars.filter(b => b.best);
    expect(best.length).toBe(1);
    expect(best[0]!.start).toBe("2026-11-15");
    expect(best[0]!.heightRatio).toBeCloseTo(13 / 14.3);
  });
  it("null or zero target has no line", () => {
    expect(buildTrendBars([], w30, null, null).targetRatio).toBeNull();
    expect(buildTrendBars([], w30, 0, null).targetRatio).toBeNull();
  });
  it("no rows gives zero ratios, never NaN", () => {
    const { bars } = buildTrendBars([], w30, null, null);
    for (const b of bars) {
      expect(b.heightRatio).toBe(0);
      expect(b.best).toBe(false);
    }
  });
  it("ignores rows outside the window", () => {
    const { bars } = buildTrendBars([{ date: "2026-12-05", total: 40 }, { date: "2026-10-01", total: 40 }], w30, null, null);
    expect(bars.every(b => b.value === 0)).toBe(true);
  });
});

const breeds: BreedInfo[] = [
  { id: "a", label: "Rhode Island Red", count: 6, averageProduction: 0.75, deleted: false },
  { id: "b", label: "Barred Rock", count: 5, averageProduction: 0.9, deleted: false },
  { id: "c", label: "Easter Egger", count: 5, averageProduction: 0.9, deleted: false },
];

describe("breedRateRows", () => {
  it("computes per day and shared-scale ratios, sorted desc", () => {
    const rows = breedRateRows(
      [{ breedId: "c", total: 63 }, { breedId: "a", total: 102 }, { breedId: "b", total: 84 }],
      breeds,
      30,
    );
    expect(rows.map(r => r.label)).toEqual(["Rhode Island Red · 6", "Barred Rock · 5", "Easter Egger · 5"]);
    expect(rows.map(r => r.perDay)).toEqual([3.4, 2.8, 2.1]);
    expect(rows[0]!.ratio).toBeCloseTo(0.756, 2);
    expect(rows[1]!.ratio).toBeCloseTo(0.622, 2);
    expect(rows[2]!.ratio).toBeCloseTo(0.467, 2);
    expect(rows.map(r => r.tone)).toEqual(["warm", "primary", "alt"]);
    expect(rows.map(r => r.key)).toEqual(["a", "b", "c"]);
  });
  it("lists a deleted breed only when it laid", () => {
    const withDeleted: BreedInfo[] = [
      ...breeds,
      { id: "d", label: "Old", count: 2, averageProduction: 0.5, deleted: true },
      { id: "e", label: "Gone", count: 1, averageProduction: 0.5, deleted: true },
    ];
    const rows = breedRateRows([{ breedId: "d", total: 30 }], withDeleted, 30);
    expect(rows.map(r => r.key)).toContain("d");
    expect(rows.map(r => r.key)).not.toContain("e");
  });
  it("lists a breed with zero eggs at ratio 0", () => {
    const rows = breedRateRows([{ breedId: "a", total: 90 }], breeds, 30);
    const b = rows.find(r => r.key === "b")!;
    expect(b.perDay).toBe(0);
    expect(b.ratio).toBe(0);
  });
  it("merges null and unknown ids into one Unattributed row, last", () => {
    const rows = breedRateRows(
      [{ breedId: null, total: 30 }, { breedId: "zzz", total: 30 }, { breedId: "a", total: 1 }],
      breeds,
      30,
    );
    const last = rows[rows.length - 1]!;
    expect(last).toMatchObject({ key: "unattributed", label: "Unattributed", perDay: 2, tone: "unattributed" });
    expect(rows.filter(r => r.label === "Unattributed").length).toBe(1);
    expect(last.ratio).toBeGreaterThan(0);
    expect(last.ratio).toBeLessThanOrEqual(1);
  });
  it("omits Unattributed at zero", () => {
    const rows = breedRateRows([{ breedId: null, total: 0 }], breeds, 30);
    expect(rows.some(r => r.label === "Unattributed")).toBe(false);
  });
  it("empty gives []", () => {
    expect(breedRateRows([], [], 30)).toEqual([]);
  });
  it("zero scale gives ratio 0", () => {
    const rows = breedRateRows([], [{ id: "x", label: "X", count: 0, averageProduction: 0.9, deleted: false }], 30);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.ratio).toBe(0);
  });
});

describe("topCategories", () => {
  it("names the largest, lower-cased", () => {
    const rows = [
      { category: "medication", total: 5 },
      { category: "feed", total: 40 },
      { category: "other", total: 31 },
    ];
    expect(topCategories(rows)).toBe("feed, other");
    expect(topCategories(rows, 1)).toBe("feed");
  });
  it("empty gives empty string", () => {
    expect(topCategories([])).toBe("");
  });
});

describe("trendChartA11y", () => {
  const s = { total: 250, avgPerDay: 8.333, bestDay: { date: "2026-11-15", total: 13 } };
  it("matches the mockup label", () => {
    expect(trendChartA11y("30d", s, 12).label).toBe("Eggs per day for the last 30 days, against a target of 12");
  });
  it("omits the target when none", () => {
    expect(trendChartA11y("7d", s, null).label).toBe("Eggs per day for the last 7 days");
    expect(trendChartA11y("1y", s, 0).label).toBe("Eggs per day for the last year");
    expect(trendChartA11y("90d", s, 11.5).label).toBe("Eggs per day for the last 90 days, against a target of 11.5");
  });
  it("describes the value", () => {
    expect(trendChartA11y("30d", s, 12).value).toBe("250 eggs, 8.3 a day, best day 13 on November 15");
    expect(trendChartA11y("30d", { ...s, bestDay: null }, 12).value).toBe("250 eggs, 8.3 a day");
  });
});

describe("breedRateRows name and count", () => {
  it("carries the breed name and count, null count for Unattributed", () => {
    const rows = breedRateRows([{ breedId: "a", total: 30 }, { breedId: null, total: 3 }], breeds, 30);
    expect(rows[0]).toMatchObject({ name: "Rhode Island Red", count: 6 });
    expect(rows[rows.length - 1]).toMatchObject({ name: "Unattributed", count: null });
  });
});

describe("breedRateA11yLabel", () => {
  it("reads name, hens and eggs a day", () => {
    const rows = breedRateRows([{ breedId: "a", total: 102 }], breeds, 30);
    expect(breedRateA11yLabel(rows[0]!)).toBe("Rhode Island Red, 6 hens, 3.4 eggs a day");
  });
  it("uses hen for one", () => {
    const rows = breedRateRows([], [{ id: "x", label: "Silkie", count: 1, averageProduction: 0.5, deleted: false }], 7);
    expect(breedRateA11yLabel(rows[0]!)).toBe("Silkie, 1 hen, 0.0 eggs a day");
  });
  it("leaves out hens for Unattributed", () => {
    const rows = breedRateRows([{ breedId: null, total: 63 }], [], 30);
    expect(breedRateA11yLabel(rows[0]!)).toBe("Unattributed, 2.1 eggs a day");
  });
});

describe("trendStats", () => {
  const summary = { total: 248, avgPerDay: 248 / 30, bestDay: { date: "2026-11-14", total: 13 } };
  it("computes per dozen, dozens, spent, note and lay rate", () => {
    const s = trendStats(summary, [{ category: "feed", total: 50 }, { category: "bedding", total: 21 }], 16);
    expect(s.spent).toBe(71);
    expect(s.dozens).toBeCloseTo(20.667, 2);
    expect(s.perDozen).toBeCloseTo(71 / (248 / 12), 5);
    expect(s.spentNote).toBe("feed, bedding");
    expect(s.layRate).toBe(52);
  });
  it("no eggs gives per dozen null, no birds gives lay rate null", () => {
    const s = trendStats({ total: 0, avgPerDay: 0, bestDay: null }, [{ category: "feed", total: 10 }], 0);
    expect(s.perDozen).toBeNull();
    expect(s.dozens).toBe(0);
    expect(s.layRate).toBeNull();
  });
  it("no expenses gives spent 0 and an empty note; zero-total rows are not named", () => {
    expect(trendStats(summary, [], 16)).toMatchObject({ spent: 0, spentNote: "", perDozen: 0 });
    expect(trendStats(summary, [{ category: "feed", total: 0 }], 16).spentNote).toBe("");
    expect(trendStats(summary, [{ category: "feed", total: 0 }, { category: "bedding", total: 5 }], 16).spentNote).toBe(
      "bedding",
    );
  });
});

describe("trendsAxisLabels", () => {
  it("labels the first and last day of the window", () => {
    expect(trendsAxisLabels("30d", trendsWindow("30d", "2026-11-30"))).toEqual({ fromLabel: "Nov 1", toLabel: "Nov 30" });
    expect(trendsAxisLabels("7d", trendsWindow("7d", "2026-01-02"))).toEqual({ fromLabel: "Dec 27", toLabel: "Jan 2" });
  });
  it("uses month and year for a year", () => {
    expect(trendsAxisLabels("1y", trendsWindow("1y", "2026-12-03"))).toEqual({ fromLabel: "Dec 2025", toLabel: "Dec 2026" });
  });
});

describe("bestDayLabel", () => {
  it("names the best day", () => {
    expect(bestDayLabel({ total: 248, avgPerDay: 8.3, bestDay: { date: "2026-11-14", total: 13 } })).toBe(
      "Best day: 13 on Nov 14",
    );
  });
  it("says when nothing was logged", () => {
    expect(bestDayLabel({ total: 0, avgPerDay: 0, bestDay: null })).toBe("No eggs logged");
  });
});
