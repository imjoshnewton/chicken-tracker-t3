import { describe, expect, it } from "bun:test";
import { EGGS_PER_YEAR_MAX, eggsPerYearLabel, formatEggsPerYear, parseEggsPerYear } from "./laying-rate";

function ok(text: string) {
  const r = parseEggsPerYear(text);
  if (!r.ok) throw new Error(`expected ${JSON.stringify(text)} to parse, got ${r.error}`);
  return r;
}

describe("parseEggsPerYear", () => {
  it("reads one number as eggs a year", () => {
    expect(ok("280")).toEqual({ ok: true, perYear: 280, perDay: 280 / 365 });
    expect(ok("262.5").perYear).toBe(262.5);
    expect(ok("0").perYear).toBe(0);
    expect(ok("366").perYear).toBe(366);
    expect(EGGS_PER_YEAR_MAX).toBe(366);
  });
  it("reads a range as its midpoint", () => {
    for (const text of ["250–300", "250-300", "250 — 300", "250 to 300", " 250 – 300 "]) {
      expect(ok(text).perYear).toBe(275);
      expect(ok(text).perDay).toBe(275 / 365);
    }
  });
  it("is empty for blank text", () => {
    expect(parseEggsPerYear("")).toEqual({ ok: false, error: "empty" });
    expect(parseEggsPerYear("   ")).toEqual({ ok: false, error: "empty" });
  });
  it("is invalid for anything else", () => {
    for (const text of ["abc", "1,000", "-5", "250–", "–300", "250 eggs", "250–300–350", "300–250"]) {
      expect(parseEggsPerYear(text)).toEqual({ ok: false, error: "invalid" });
    }
  });
  it("is out of range above 366", () => {
    expect(parseEggsPerYear("400")).toEqual({ ok: false, error: "range" });
    expect(parseEggsPerYear("250–400")).toEqual({ ok: false, error: "range" });
  });
});

describe("formatEggsPerYear", () => {
  it("rounds eggs a day to whole eggs a year", () => {
    expect(formatEggsPerYear(0.8)).toBe("292");
    expect(formatEggsPerYear(0.7)).toBe("256");
    expect(formatEggsPerYear(0.55)).toBe("201");
    expect(formatEggsPerYear(0.0137)).toBe("5");
    expect(formatEggsPerYear(275 / 365)).toBe("275");
    expect(formatEggsPerYear(0)).toBe("0");
    expect(formatEggsPerYear(5)).toBe("1825");
    expect(formatEggsPerYear(NaN)).toBe("");
    expect(formatEggsPerYear(Infinity)).toBe("");
  });
  it("round-trips within half an egg a year", () => {
    for (const x of [0.8, 0.7, 0.55, 0.0137]) {
      const back = ok(formatEggsPerYear(x));
      expect(Math.abs(back.perDay - x)).toBeLessThanOrEqual(0.5 / 365 + 1e-12);
    }
  });
});

describe("eggsPerYearLabel", () => {
  it("says roughly how many eggs a year", () => {
    expect(eggsPerYearLabel(0.8)).toBe("≈ 292 eggs a year");
  });
});
