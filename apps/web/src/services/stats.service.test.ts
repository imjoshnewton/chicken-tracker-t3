import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let ownerError: unknown = null;
const assertFlockOwner = mock(async (_flockId: string, _userId: string) => {
  if (ownerError) throw ownerError;
});
let breedRows: { breedId: string | null; total: string }[] = [];
let categoryRows: { category: string; total: string | number }[] = [];
let dailyRows: { date: string; total: string }[] = [];
const getDailyTotals = mock(async (..._args: unknown[]) => dailyRows);
const getBreedTotals = mock(async (..._args: unknown[]) => breedRows);
const getCategoryTotals = mock(async (..._args: unknown[]) => categoryRows);

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ withTransaction: async () => undefined }));
// Reads used by the flock-level stats; each records that it ran.
const reads: string[] = [];
const read = (name: string, value: unknown) => async () => {
  reads.push(name);
  return value;
};
mock.module("../data/logs.repository", () => ({
  getBreedTotals,
  getDailyTotals,
  getLogsByFlockAndDateRange: read("logsByRange", []),
  getAvgLogsByDateRange: read("avg", null),
  getProductionByMonth: read("production", []),
  getBreedStatsByDateRange: read("breedStats", []),
  getLogStatsByDateRange: read("logStats", null),
}));
mock.module("../data/expenses.repository", () => ({
  getCategoryTotals,
  getExpensesByMonth: read("expensesByMonth", []),
  getExpensesByCategory: read("expensesByCategory", []),
}));
mock.module("../data/flocks.repository", () => ({
  getFlockBasic: read("flockBasic", { id: "f1", name: "Hens", imageUrl: "" }),
}));
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const {
  getBreedRates,
  getRangeExpenses,
  getMonthSummary,
  getStats,
  getExpenseStats,
  getBreedStats,
  getFlockSummary,
} =
  await import("./stats.service");

const params = { userId: "u1", flockId: "f1", from: "2026-11-01", to: "2026-12-01" };

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return (error as TRPCError).code;
}

describe("stats service range reads", () => {
  beforeEach(() => {
    ownerError = null;
    breedRows = [];
    categoryRows = [];
    assertFlockOwner.mockClear();
    getBreedTotals.mockClear();
    getDailyTotals.mockClear();
    dailyRows = [];
    getCategoryTotals.mockClear();
  });

  test("getBreedRates rejects NOT_FOUND without reading", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(await code(getBreedRates(params))).toBe("NOT_FOUND");
    expect(getBreedTotals).not.toHaveBeenCalled();
  });

  test("getRangeExpenses rejects NOT_FOUND without reading", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(await code(getRangeExpenses(params))).toBe("NOT_FOUND");
    expect(getCategoryTotals).not.toHaveBeenCalled();
  });

  test("getBreedRates passes the range through and converts totals", async () => {
    breedRows = [
      { breedId: null, total: "7" },
      { breedId: "b1", total: "12" },
    ];
    const result = await getBreedRates(params);
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1"]);
    expect(getBreedTotals.mock.calls[0]?.slice(1)).toEqual(["f1", "2026-11-01", "2026-12-01"]);
    expect(result).toEqual([
      { breedId: null, total: 7 },
      { breedId: "b1", total: 12 },
    ]);
  });

  test("getRangeExpenses passes the range through and converts totals", async () => {
    categoryRows = [{ category: "feed", total: "29.5" }];
    const result = await getRangeExpenses(params);
    expect(getCategoryTotals.mock.calls[0]?.slice(1)).toEqual(["f1", "2026-11-01", "2026-12-01"]);
    expect(result).toEqual([{ category: "feed", total: 29.5 }]);
  });
  test("getMonthSummary rejects NOT_FOUND without any read", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(
      await code(getMonthSummary({ userId: "u1", flockId: "f1", month: "2026-11", today: "2026-12-03" })),
    ).toBe("NOT_FOUND");
    expect(getDailyTotals).not.toHaveBeenCalled();
    expect(getBreedTotals).not.toHaveBeenCalled();
    expect(getCategoryTotals).not.toHaveBeenCalled();
  });

  test("getMonthSummary reads one past-month range and converts totals", async () => {
    dailyRows = [{ date: "2026-11-02", total: "7" }];
    breedRows = [{ breedId: "b1", total: "7" }];
    categoryRows = [{ category: "feed", total: "29.5" }];
    const s = await getMonthSummary({ userId: "u1", flockId: "f1", month: "2026-11", today: "2026-12-03" });
    for (const read of [getDailyTotals, getBreedTotals, getCategoryTotals]) {
      expect(read.mock.calls[0]?.slice(1)).toEqual(["f1", "2026-11-01", "2026-12-01"]);
    }
    expect(s.totalEggs).toBe(7);
    expect(s.breedTotals).toEqual([{ breedId: "b1", total: 7 }]);
    expect(s.totalSpent).toBe(29.5);
  });

  test("getMonthSummary stops the current month at today for every read", async () => {
    dailyRows = [
      { date: "2026-12-02", total: "4" },
      { date: "2026-12-03", total: "6" },
    ];
    const s = await getMonthSummary({ userId: "u1", flockId: "f1", month: "2026-12", today: "2026-12-03" });
    for (const read of [getDailyTotals, getBreedTotals, getCategoryTotals]) {
      expect(read.mock.calls[0]?.slice(1)).toEqual(["f1", "2026-12-01", "2026-12-04"]);
    }
    expect(s.days).toBe(3);
    expect(s.daysLogged).toBeLessThanOrEqual(s.days);
  });
});

describe("stats service flock reads check ownership", () => {
  const today = new Date(2026, 11, 2);
  const calls = {
    getStats: () =>
      getStats({ userId: "u2", flockId: "f1", range: { from: today, to: today }, today }),
    getExpenseStats: () => getExpenseStats({ userId: "u2", flockId: "f1", today, numMonths: 6 }),
    getBreedStats: () => getBreedStats({ userId: "u2", flockId: "f1", today }),
    getFlockSummary: () => getFlockSummary({ userId: "u2", flockId: "f1", month: "11", year: "2026" }),
  };

  beforeEach(() => {
    ownerError = null;
    reads.length = 0;
    assertFlockOwner.mockClear();
  });

  for (const [name, call] of Object.entries(calls)) {
    test(`${name}: another user's flock is NOT_FOUND and nothing is read`, async () => {
      ownerError = new TRPCError({ code: "NOT_FOUND" });
      expect(await code(call())).toBe("NOT_FOUND");
      expect(reads).toEqual([]);
      expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u2"]);
    });

    test(`${name}: the owner reads`, async () => {
      await call();
      expect(reads.length).toBeGreaterThan(0);
    });
  }
});
