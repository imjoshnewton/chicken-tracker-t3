import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let ownerError: unknown = null;
const assertFlockOwner = mock(async (_flockId: string, _userId: string, _dbOrTx?: unknown) => {
  if (ownerError) throw ownerError;
});
type Item = { id: string; date: string; amount: number; category: string; memo: string | null };
let pageRows: Item[] = [];
const getFlockExpensePage = mock(async (..._args: unknown[]) => pageRows);
const ownExpense = { id: "e1", date: "2026-12-01", amount: 12.5, category: "feed", memo: null, flockId: "f1" };
let deleted: (typeof ownExpense)[] = [];
const deleteExpense = mock(async (..._args: unknown[]) => deleted);
// Retries like the real helper: anything thrown inside the callback is tried again.
const executeWithRetry = mock(async <T>(fn: () => Promise<T>) => {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
});

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ executeWithRetry, withTransaction: async () => undefined }));
// The user lock as a recorder: it runs the callback on `fakeTx`, or refuses with `lockError`.
const fakeTx = { tx: "fake" };
let lockError: unknown = null;
const withUserWriteLock = mock(async (_db: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => {
  if (lockError) throw lockError;
  return fn(fakeTx);
});
mock.module("../data/user-lock", () => ({ withUserWriteLock }));
const forbidden = () => new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
const createExpenseRepo = mock(async (..._args: unknown[]) => []);
let updated: (typeof ownExpense)[] = [];
const updateExpenseRepo = mock(async (..._args: unknown[]) => updated);
mock.module("../data/expenses.repository", () => ({
  getFlockExpensePage,
  deleteExpense,
  createExpense: createExpenseRepo,
  updateExpense: updateExpenseRepo,
}));
mock.module("../data/flocks.repository", () => ({}));
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const service = await import("./expenses.service");

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return (error as TRPCError).code;
}

const rows = (n: number): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `e${i}`, date: "2026-12-01", amount: 1, category: "feed", memo: null }));

describe("expenses service getFlockExpensePage", () => {
  beforeEach(() => {
    ownerError = null;
    pageRows = [];
    assertFlockOwner.mockClear();
    getFlockExpensePage.mockClear();
  });

  test("NOT_FOUND propagates and the repository is not called", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(await code(service.getFlockExpensePage({ userId: "u1", flockId: "f1", cursor: 0 }))).toBe(
      "NOT_FOUND",
    );
    expect(getFlockExpensePage).not.toHaveBeenCalled();
  });

  test("cursor 0 reads offset 0, limit 26", async () => {
    await service.getFlockExpensePage({ userId: "u1", flockId: "f1", cursor: 0 });
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1"]);
    expect(getFlockExpensePage.mock.calls[0]?.slice(1)).toEqual(["f1", 0, 26]);
  });

  test("cursor 2 reads offset 50", async () => {
    await service.getFlockExpensePage({ userId: "u1", flockId: "f1", cursor: 2 });
    expect(getFlockExpensePage.mock.calls[0]?.slice(1)).toEqual(["f1", 50, 26]);
  });

  test("26 rows at cursor 2 give 25 items and next cursor 3", async () => {
    pageRows = rows(26);
    const page = await service.getFlockExpensePage({ userId: "u1", flockId: "f1", cursor: 2 });
    expect(page.items).toEqual(rows(25));
    expect(page.nextCursor).toBe(3);
  });

  test("fewer rows end the pages", async () => {
    pageRows = rows(4);
    const page = await service.getFlockExpensePage({ userId: "u1", flockId: "f1", cursor: 0 });
    expect(page).toEqual({ items: rows(4), nextCursor: null });
  });
});

describe("expenses service deleteExpense", () => {
  beforeEach(() => {
    deleted = [];
    lockError = null;
    deleteExpense.mockClear();
    executeWithRetry.mockClear();
    withUserWriteLock.mockClear();
  });

  test("the repository receives the lock's transaction, the expense id and the user id", async () => {
    deleted = [ownExpense];
    await service.deleteExpense("e1", "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(deleteExpense.mock.calls[0]).toEqual([fakeTx, "e1", "u1"]);
  });

  test("a refused lock is FORBIDDEN and nothing is deleted", async () => {
    lockError = forbidden();
    expect(await code(service.deleteExpense("e1", "u1"))).toBe("FORBIDDEN");
    expect(deleteExpense).not.toHaveBeenCalled();
  });

  test("an own entry is deleted and returned", async () => {
    deleted = [ownExpense];
    expect(await service.deleteExpense("e1", "u1")).toEqual(ownExpense);
  });

  test("another user's entry or a missing id is NOT_FOUND, without a retry", async () => {
    deleted = [];
    expect(await code(service.deleteExpense("e1", "u1"))).toBe("NOT_FOUND");
    expect(deleteExpense).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
  });
});

describe("expenses service createExpense", () => {
  const input = { flockId: "f1", date: "2026-12-01", amount: 12.5, category: "feed" };

  beforeEach(() => {
    ownerError = null;
    lockError = null;
    assertFlockOwner.mockClear();
    createExpenseRepo.mockClear();
    withUserWriteLock.mockClear();
  });

  test("another user's flock is NOT_FOUND and nothing is inserted", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(await code(service.createExpense(input, "u2"))).toBe("NOT_FOUND");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u2", fakeTx]);
    expect(createExpenseRepo).not.toHaveBeenCalled();
  });

  test("runs under the owner's lock: the check and the insert get its transaction", async () => {
    await service.createExpense(input, "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1", fakeTx]);
    expect(createExpenseRepo.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock is FORBIDDEN and nothing is inserted", async () => {
    lockError = forbidden();
    expect(await code(service.createExpense(input, "u1"))).toBe("FORBIDDEN");
    expect(createExpenseRepo).not.toHaveBeenCalled();
  });

  test("the owner's expense is inserted with only the expected fields", async () => {
    await service.createExpense({ ...input, memo: "m", id: "x" } as never, "u1");
    const row = createExpenseRepo.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(row).toMatchObject({ flockId: "f1", amount: 12.5, category: "feed", memo: "m" });
    expect(row.id).not.toBe("x");
  });
});

describe("expenses service updateExpense", () => {
  const input = { id: "e1", date: "2026-12-02", amount: 20, category: "feed", memo: "" };
  const updatedRow = { ...ownExpense, date: "2026-12-02", amount: 20 };

  beforeEach(() => {
    updated = [updatedRow];
    lockError = null;
    updateExpenseRepo.mockClear();
    executeWithRetry.mockClear();
    withUserWriteLock.mockClear();
  });

  test("another user's expense or a missing id is NOT_FOUND, without a retry", async () => {
    updated = [];
    expect(await code(service.updateExpense(input, "u1"))).toBe("NOT_FOUND");
    expect(updateExpenseRepo).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
  });

  test("runs under the owner's lock: the owner-scoped update gets its transaction", async () => {
    await service.updateExpense(input, "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(updateExpenseRepo.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock is FORBIDDEN and nothing is updated", async () => {
    lockError = forbidden();
    expect(await code(service.updateExpense(input, "u1"))).toBe("FORBIDDEN");
    expect(updateExpenseRepo).not.toHaveBeenCalled();
  });

  test("the repository gets ids, user and only the edit fields; empty memo is null", async () => {
    await service.updateExpense({ ...input, flockId: "f9", userId: "u2" } as never, "u1");
    expect(updateExpenseRepo.mock.calls[0]?.slice(1)).toEqual([
      "e1",
      "u1",
      { date: "2026-12-02", amount: 20, category: "feed", memo: null },
    ]);
  });

  test("memo and category are trimmed", async () => {
    await service.updateExpense({ ...input, memo: "  bag ", category: " feed  " }, "u1");
    expect(updateExpenseRepo.mock.calls[0]?.[3]).toMatchObject({ memo: "bag", category: "feed" });
  });

  test("the updated row is returned", async () => {
    expect(await service.updateExpense(input, "u1")).toEqual(updatedRow);
  });
});

