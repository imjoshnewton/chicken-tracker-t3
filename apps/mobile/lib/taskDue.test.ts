import { describe, expect, it } from "bun:test";
import { addDaysDateOnly, toDateOnly, utcTimestamp, utcTimestampToDate, utcTimestampToDateOnly } from "@flocknerd/shared";

import { nextDueDate } from "./taskDue";

// Run under TZ=Pacific/Auckland and TZ=America/Los_Angeles.
describe("nextDueDate", () => {
  it("title-only edit keeps 2026-12-03 18:00:00.000", () => {
    const original = "2026-12-03 18:00:00.000";
    const day = utcTimestampToDateOnly(original)!;
    expect(utcTimestamp(nextDueDate(original, day))).toBe(original);
  });

  it("keeps the exact instant, milliseconds included, when the day is unchanged", () => {
    const original = "2026-06-15 23:30:12.345";
    expect(utcTimestamp(nextDueDate(original, utcTimestampToDateOnly(original)!))).toBe(original);
  });

  it("a new day keeps the original local time of day", () => {
    const original = "2026-12-03 18:00:00.000";
    const before = utcTimestampToDate(original)!;
    const picked = addDaysDateOnly(utcTimestampToDateOnly(original)!, 2);
    const next = nextDueDate(original, picked);
    expect(toDateOnly(next)).toBe(picked);
    expect([next.getHours(), next.getMinutes(), next.getSeconds(), next.getMilliseconds()]).toEqual([
      before.getHours(),
      before.getMinutes(),
      before.getSeconds(),
      before.getMilliseconds(),
    ]);
  });

  it("moving to an earlier day also keeps the time of day", () => {
    const original = "2026-12-03 09:15:00.000";
    const before = utcTimestampToDate(original)!;
    const picked = addDaysDateOnly(utcTimestampToDateOnly(original)!, -10);
    const next = nextDueDate(original, picked);
    expect(toDateOnly(next)).toBe(picked);
    expect(next.getHours()).toBe(before.getHours());
    expect(next.getMinutes()).toBe(15);
  });

  it("a missing or unreadable original falls back to local midnight of the picked day", () => {
    for (const original of [null, undefined, "", "not a date"]) {
      const next = nextDueDate(original, "2026-12-05");
      expect(toDateOnly(next)).toBe("2026-12-05");
      expect([next.getHours(), next.getMinutes()]).toEqual([0, 0]);
    }
  });
});
