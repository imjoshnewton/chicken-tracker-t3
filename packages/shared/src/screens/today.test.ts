import { describe, expect, it } from "bun:test";
import { addDaysDateOnly, toDateOnly } from "../date-only";
import {
  buildDailySeries,
  buildWeekChart,
  choresForToday,
  notQueryFor,
  prefillCount,
  sevenDayAverage,
  weekChartValue,
  weekPercent,
  withTodayTotal,
  type ChoreTask,
  type DayTotal,
} from "./today";

const today = "2026-12-02";

function series(totals: number[], logged?: boolean[], end = today): DayTotal[] {
  return totals.map((total, i) => ({
    date: addDaysDateOnly(end, i - (totals.length - 1)),
    total,
    hasLogs: logged ? logged[i]! : total > 0,
  }));
}

describe("buildDailySeries", () => {
  it("sums rows and marks logged days", () => {
    const s = buildDailySeries([{ date: "2026-12-01", total: 3 }, { date: "2026-12-01", total: 2 }], today, 8);
    expect(s.length).toBe(8);
    expect(s[7]).toEqual({ date: today, total: 0, hasLogs: false });
    expect(s[6]).toEqual({ date: "2026-12-01", total: 5, hasLogs: true });
    expect(s[0]!.date).toBe("2026-11-25");
  });
  it("a saved zero today is logged", () => {
    const s = buildDailySeries([{ date: today, total: 0 }], today, 8);
    expect(s[7]).toEqual({ date: today, total: 0, hasLogs: true });
  });
  it("crosses a month boundary", () => {
    const s = buildDailySeries([], "2026-03-02", 4);
    expect(s.map(d => d.date)).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  });
});

describe("average and prefill", () => {
  it("average of the 7 days before today", () => {
    const s = series([100, 10, 8, 7, 8, 8, 8, 9, 50]).slice(-8);
    expect(sevenDayAverage(s)).toBeCloseTo(58 / 7);
  });
  it("prefill rounds the average", () => {
    expect(prefillCount(series([10, 8, 7, 8, 8, 8, 9, 0]))).toBe(8);
  });
  it("falls back to yesterday", () => {
    expect(prefillCount(series([0, 0, 0, 0, 0, 0, 3, 0]))).toBe(3);
  });
  it("all zero is 0", () => {
    expect(prefillCount(series([0, 0, 0, 0, 0, 0, 0, 0]))).toBe(0);
  });
});

describe("buildWeekChart", () => {
  it("shows 7 bars with ratio against the target", () => {
    const bars = buildWeekChart(series([0, 1, 2, 3, 4, 5, 10, 0]), 4, 12);
    expect(bars.length).toBe(7);
    expect(bars[5]!.value).toBe(10);
    expect(bars[5]!.heightRatio).toBeCloseTo(10 / 12);
    expect(bars[6]).toMatchObject({ value: 4, pending: true, isToday: true });
    expect(bars[6]!.heightRatio).toBeCloseTo(4 / 12);
    expect(bars[0]!.isToday).toBe(false);
    expect(bars[0]!.dayLetter.length).toBe(1);
  });
  it("saved today is not pending, including a saved zero", () => {
    const logged = buildWeekChart(series([0, 0, 0, 0, 0, 0, 0, 6], [false, false, false, false, false, false, false, true]), 99, 12);
    expect(logged[6]).toMatchObject({ value: 6, pending: false });
    const zero = buildWeekChart(series([0, 0, 0, 0, 0, 0, 0, 0], [false, false, false, false, false, false, false, true]), 5, 12);
    expect(zero[6]).toMatchObject({ value: 0, pending: false });
  });
  it("target 0 and all zero gives zero ratios, never NaN", () => {
    const bars = buildWeekChart(series([0, 0, 0, 0, 0, 0, 0, 0]), 0, 0);
    expect(bars.every(b => b.heightRatio === 0)).toBe(true);
  });
  it("ratio stays within 1 when values exceed target", () => {
    const bars = buildWeekChart(series([0, 0, 0, 0, 0, 0, 20, 0]), 30, 12);
    expect(Math.max(...bars.map(b => b.heightRatio))).toBe(1);
  });
});

describe("weekPercent", () => {
  it("uses the 7 shown days only and ignores unsaved counts", () => {
    // index 0 is 7 days ago (20, must not count); shown days are indexes 1..7
    const s = series([20, 7, 7, 7, 7, 7, 7, 0], [true, true, true, true, true, true, true, true]);
    expect(weekPercent(s, Array(7).fill(6))).toBe(Math.round(((6 * 7) / 7 / 6) * 100));
  });
  it("is null with no target", () => {
    expect(weekPercent(series([1, 1, 1, 1, 1, 1, 1, 1]), [0, 0, 0, 0, 0, 0, 0])).toBeNull();
  });
  const ones = [1, 1, 1, 1, 1, 1, 1, 1];
  const allLogged = Array(8).fill(true);
  it("is 100 when logged totals equal the targets", () => {
    expect(weekPercent(series(ones, allLogged), [1, 1, 1, 1, 1, 1, 1])).toBe(100);
  });
  it("halves with doubled targets", () => {
    expect(weekPercent(series(ones, allLogged), [2, 2, 2, 2, 2, 2, 2])).toBe(50);
  });
  it("sums the week rather than comparing per day", () => {
    expect(weekPercent(series([0, 0, 0, 0, 0, 0, 0, 7], allLogged), [1, 1, 1, 1, 1, 1, 1])).toBe(100);
  });
  it("treats missing targets as 0", () => {
    expect(weekPercent(series(ones, allLogged), [])).toBeNull();
    expect(weekPercent(series(ones, allLogged), [2, 2, 2, 2, 2, 2])).toBe(Math.round((1 / (12 / 7)) * 100));
  });
});

function utcStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

function task(over: Partial<ChoreTask> & { id: string }): ChoreTask {
  return { title: over.id, dueDate: "2026-12-02 00:00:00", recurrence: null, completed: false, completedAt: null, ...over };
}

describe("choresForToday", () => {
  const now = new Date();
  const localToday = toDateOnly(now);
  const at = (dayOffset: number, h: number, m: number) =>
    utcStamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, h, m, 0));

  it("orders overdue then due, excludes future, includes done today", () => {
    const items = choresForToday(
      [
        task({ id: "due-b", dueDate: at(0, 12, 0), recurrence: "weekly" }),
        task({ id: "over-late", dueDate: at(-1, 12, 0) }),
        task({ id: "future", dueDate: at(1, 12, 0) }),
        task({ id: "due-a", dueDate: at(0, 8, 0) }),
        task({ id: "over-early", dueDate: at(-2, 12, 0), recurrence: "daily" }),
        task({ id: "done-today", dueDate: at(0, 9, 0), completed: true, completedAt: at(0, 10, 0) }),
        task({ id: "done-old", dueDate: at(-1, 9, 0), completed: true, completedAt: at(-1, 10, 0) }),
      ],
      localToday,
    );
    expect(items.map(i => i.task.id)).toEqual(["over-early", "over-late", "due-a", "due-b", "done-today"]);
    expect(items.map(i => i.state)).toEqual(["overdue", "overdue", "due", "due", "done"]);
    expect(items.map(i => i.meta)).toEqual(["Overdue", "Overdue", "Today", "Weekly", "Done"]);
  });
  it("maps recurrence labels", () => {
    const items = choresForToday(
      [
        task({ id: "d", dueDate: at(0, 9, 0), recurrence: "daily" }),
        task({ id: "m", dueDate: at(0, 10, 0), recurrence: "monthly" }),
        task({ id: "e", dueDate: at(0, 11, 0), recurrence: "" }),
      ],
      localToday,
    );
    expect(items.map(i => i.meta)).toEqual(["Daily", "Monthly", "Today"]);
  });
  it("local 23:30 today is due, local 00:30 tomorrow is excluded", () => {
    const items = choresForToday([task({ id: "late", dueDate: at(0, 23, 30) }), task({ id: "tomorrow", dueDate: at(1, 0, 30) })], localToday);
    expect(items.map(i => i.task.id)).toEqual(["late"]);
  });
  it("skips unparseable due dates", () => {
    expect(choresForToday([task({ id: "x", dueDate: "" })], localToday)).toEqual([]);
  });
});

describe("withTodayTotal", () => {
  it("replaces only today's row", () => {
    const s = series([1, 2, 3, 4, 5, 6, 7, 0]);
    const out = withTodayTotal(s, 9, true);
    expect(out[7]).toMatchObject({ date: today, total: 9, hasLogs: true });
    expect(out.slice(0, 7)).toEqual(s.slice(0, 7));
    expect(s[7]!.total).toBe(0);
    expect(withTodayTotal([], 1, true)).toEqual([]);
  });
});

describe("weekChartValue", () => {
  it("lists each day and the percent when known", () => {
    const bars = buildWeekChart(series([0, 1, 2, 3, 4, 5, 6, 0], [true, true, true, true, true, true, true, false]), 2, 6);
    const text = weekChartValue(bars, 50);
    expect(text).toContain("Thursday: 1");
    expect(text).toContain("Wednesday: 2 (not logged yet)");
    expect(text.endsWith("50% of breed target")).toBe(true);
    expect(text.split(", ").length).toBe(8);
  });
  it("omits the percent when null", () => {
    const bars = buildWeekChart(series([1, 1, 1, 1, 1, 1, 1, 1]), 0, 0);
    expect(weekChartValue(bars, null)).not.toContain("target");
  });
});

describe("notQueryFor", () => {
  const input = { flockId: "f1", from: "2026-11-25", to: "2026-12-03" };
  const key = (i: unknown) => ({ queryKey: [["stats", "getDailyTotals"], { input: i, type: "query" }] as const });
  it("skips only the query with exactly that input", () => {
    const keep = notQueryFor(input);
    expect(keep(key({ ...input }))).toBe(false);
    expect(keep(key({ ...input, from: "2026-11-01" }))).toBe(true);
    expect(keep(key({ ...input, flockId: "f2" }))).toBe(true);
    expect(keep(key({ ...input, extra: 1 }))).toBe(true);
  });
  it("matches queries with no input", () => {
    const keep = notQueryFor(input);
    expect(keep({ queryKey: [["stats", "getDailyTotals"]] })).toBe(true);
    expect(keep(key(undefined))).toBe(true);
  });
});
