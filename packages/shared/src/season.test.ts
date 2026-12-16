import { describe, expect, it } from "bun:test";
import { addDaysDateOnly } from "./date-only";
import {
  averageTarget,
  dayLengthHours,
  layingFactor,
  seasonNote,
  seasonalTarget,
  weekTargets,
} from "./season";
import { dailyTarget } from "./stats";

const breeds = [{ count: 4, averageProduction: 250 / 365 }];

describe("dayLengthHours", () => {
  it("matches known day lengths", () => {
    expect(Math.abs(dayLengthHours("2026-06-21", 40) - 15.0)).toBeLessThan(0.2);
    expect(Math.abs(dayLengthHours("2026-12-21", 40) - 9.3)).toBeLessThan(0.2);
    expect(Math.abs(dayLengthHours("2026-03-20", 0) - 12.1)).toBeLessThan(0.2);
    expect(Math.abs(dayLengthHours("2026-12-21", 0) - 12.1)).toBeLessThan(0.2);
  });
  it("clamps polar day and night", () => {
    expect(dayLengthHours("2026-06-21", 80)).toBe(24);
    expect(dayLengthHours("2026-12-21", 80)).toBe(0);
  });
});

describe("layingFactor", () => {
  it("is full above 14h, floored below 10h, linear between", () => {
    expect(layingFactor(15)).toBe(1);
    expect(layingFactor(14)).toBe(1);
    expect(layingFactor(10)).toBe(0.1);
    expect(layingFactor(8)).toBe(0.1);
    expect(layingFactor(12)).toBeCloseTo(0.55, 10);
  });
});

describe("seasonalTarget", () => {
  it("is well below flat target in mid-February", () => {
    expect(seasonalTarget(breeds, "2026-02-15", 40.4) / dailyTarget(breeds)).toBeLessThan(0.4);
  });
  it("never exceeds the flat target and equals it in late June", () => {
    for (const lat of [25, 40, 48]) {
      let d = "2026-01-01";
      for (let i = 0; i < 365; i++) {
        expect(seasonalTarget(breeds, d, lat)).toBeLessThanOrEqual(dailyTarget(breeds) + 1e-9);
        d = addDaysDateOnly(d, 1);
      }
    }
    expect(seasonalTarget(breeds, "2026-06-21", 40)).toBeCloseTo(dailyTarget(breeds), 9);
  });
  it("is zero with no breeds or zero rate", () => {
    expect(seasonalTarget([], "2026-06-21", 40)).toBe(0);
    expect(seasonalTarget([{ count: 5, averageProduction: 0 }], "2026-06-21", 40)).toBe(0);
  });
});

describe("averageTarget", () => {
  it("is the mean over [from, to)", () => {
    const vals: number[] = [];
    let d = "2026-02-01";
    while (d < "2026-03-01") {
      vals.push(seasonalTarget(breeds, d, 40));
      d = addDaysDateOnly(d, 1);
    }
    expect(vals.length).toBe(28);
    const mean = vals.reduce((a, b) => a + b, 0) / 28;
    expect(averageTarget(breeds, "2026-02-01", "2026-03-01", 40)).toBeCloseTo(mean, 12);
  });
  it("is 0 for an empty or reversed range", () => {
    expect(averageTarget(breeds, "2026-02-01", "2026-02-01", 40)).toBe(0);
    expect(averageTarget(breeds, "2026-02-02", "2026-02-01", 40)).toBe(0);
  });
});

describe("weekTargets", () => {
  it("maps each date to its seasonal target", () => {
    const dates = ["2026-02-09", "2026-02-10", "2026-06-21"];
    expect(weekTargets(breeds, dates, 40)).toEqual(dates.map((d) => seasonalTarget(breeds, d, 40)));
  });
});

describe("seasonNote", () => {
  it("explains low-season days and is silent otherwise", () => {
    expect(seasonNote("2026-02-15", 40.4)).toBe("Lower for February's short days");
    expect(seasonNote("2026-06-15", 40.4)).toBeNull();
  });
});
