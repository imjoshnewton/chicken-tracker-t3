import { describe, expect, it } from "bun:test";
import { averagePerDay, dailyTarget, flockBirds, layRate, percentOfTarget, perDozen } from "./stats";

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

describe("trend maths", () => {
  it("per dozen", () => {
    expect(perDozen(71, 248)).toBeCloseTo(3.435, 3);
    expect(perDozen(71, 0)).toBeNull();
    expect(perDozen(0, 24)).toBe(0);
  });
  it("lay rate", () => {
    expect(layRate(8.3, 16)).toBe(52);
    expect(layRate(5, 0)).toBeNull();
  });
  it("average per day", () => {
    expect(averagePerDay(248, 30)).toBeCloseTo(8.27, 2);
    expect(averagePerDay(5, 0)).toBe(0);
  });
  it("flock birds", () => {
    expect(flockBirds([{ count: 6 }, { count: 5 }, { count: 5 }])).toBe(16);
    expect(flockBirds([])).toBe(0);
  });
});
