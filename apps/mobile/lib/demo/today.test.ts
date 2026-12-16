import { describe, expect, it } from "bun:test";

import { demoToday } from "./today";

describe("demoToday", () => {
  it("is the most recent May 15 on or before the local date", () => {
    expect(demoToday(new Date(2026, 11, 15, 10))).toBe("2026-05-15");
    expect(demoToday(new Date(2027, 2, 1, 10))).toBe("2026-05-15");
    expect(demoToday(new Date(2027, 4, 15, 0, 5))).toBe("2027-05-15");
  });
});
