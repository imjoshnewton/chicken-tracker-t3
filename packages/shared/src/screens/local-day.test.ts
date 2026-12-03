import { describe, expect, it } from "bun:test";
import { msUntilNextLocalMidnight } from "./local-day";

describe("msUntilNextLocalMidnight", () => {
  it("counts down to the next local midnight", () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 2, 23, 59, 30))).toBe(30000);
  });
  it("is a full day at local 00:00:00", () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 2, 0, 0, 0))).toBe(86400000);
  });
  it("lands on local midnight on every day of the year (covers DST changes)", () => {
    for (let day = 0; day < 366; day++) {
      for (const hour of [0, 1, 2, 3, 12, 23]) {
        const now = new Date(2026, 0, 1 + day, hour, 30, 0);
        const ms = msUntilNextLocalMidnight(now);
        expect(ms).toBeGreaterThan(0);
        const at = new Date(now.getTime() + ms);
        expect(at.getHours()).toBe(0);
        expect(at.getMinutes()).toBe(0);
        const expected = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        expect(at.getDate()).toBe(expected.getDate());
        expect(at.getMonth()).toBe(expected.getMonth());
      }
    }
  });
});
