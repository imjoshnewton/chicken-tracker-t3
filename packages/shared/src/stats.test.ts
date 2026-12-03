import { describe, expect, it } from "bun:test";
import { dailyTarget, percentOfTarget } from "./stats";

describe("stats", () => {
  it("sums count x averageProduction", () => {
    expect(dailyTarget([{ count: 4, averageProduction: 0.75 }, { count: 6, averageProduction: 1.5 }])).toBe(12);
    expect(dailyTarget([])).toBe(0);
  });
  it("percent of target, null when no target", () => {
    expect(percentOfTarget(8.3, 12)).toBe(69);
    expect(percentOfTarget(5, 0)).toBeNull();
    expect(percentOfTarget(5, -1)).toBeNull();
  });
});
