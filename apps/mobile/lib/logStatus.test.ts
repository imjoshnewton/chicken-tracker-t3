import { describe, expect, it } from "bun:test";
import { logStatus } from "./logStatus";

const base = { flockId: "f1", today: "2026-12-02", todayTotal: 0, todayHasLogs: false, count: 8, justLogged: null };

describe("logStatus", () => {
  it("not logged yet", () => {
    expect(logStatus(base)).toEqual({ pill: "Not logged yet", button: "Log 8 eggs", buttonDisabled: false });
  });
  it("singular egg, and zero is loggable", () => {
    expect(logStatus({ ...base, count: 1 }).button).toBe("Log 1 egg");
    expect(logStatus({ ...base, count: 0 })).toEqual({ pill: "Not logged yet", button: "Log 0 eggs", buttonDisabled: false });
  });
  it("already logged today", () => {
    expect(logStatus({ ...base, todayTotal: 5, todayHasLogs: true })).toEqual({
      pill: "5 logged today",
      button: "Add 8 more",
      buttonDisabled: false,
    });
  });
  it("Add more is disabled at zero", () => {
    expect(logStatus({ ...base, todayTotal: 5, todayHasLogs: true, count: 0 })).toEqual({
      pill: "5 logged today",
      button: "Add more",
      buttonDisabled: true,
    });
  });
  it("a saved zero is logged", () => {
    expect(logStatus({ ...base, todayTotal: 0, todayHasLogs: true }).pill).toBe("0 logged today");
  });
  it("just logged", () => {
    const justLogged = { flockId: "f1", date: "2026-12-02", count: 8, totalAfter: 8 };
    expect(logStatus({ ...base, todayTotal: 8, todayHasLogs: true, justLogged })).toEqual({
      pill: "Logged just now",
      button: "Logged 8 eggs",
      buttonDisabled: true,
    });
    expect(logStatus({ ...base, todayTotal: 9, todayHasLogs: true, justLogged: { ...justLogged, count: 1 } }).button).toBe(
      "Logged 1 egg",
    );
  });
  it("ignores a stale justLogged", () => {
    const justLogged = { flockId: "f1", date: "2026-12-02", count: 8, totalAfter: 8 };
    const logged = { ...base, todayTotal: 8, todayHasLogs: true };
    expect(logStatus({ ...logged, justLogged: { ...justLogged, flockId: "f2" } }).pill).toBe("8 logged today");
    expect(logStatus({ ...logged, justLogged: { ...justLogged, date: "2026-12-01" } }).pill).toBe("8 logged today");
    expect(logStatus({ ...logged, todayTotal: 3, justLogged }).pill).toBe("3 logged today");
    expect(logStatus({ ...base, todayTotal: 0, todayHasLogs: false, justLogged: { ...justLogged, totalAfter: 0, count: 0 } }).pill).toBe(
      "Not logged yet",
    );
  });
});
