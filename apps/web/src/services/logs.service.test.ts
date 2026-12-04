import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let ownerError: unknown = null;
const assertFlockOwner = mock(async (_flockId: string, _userId: string, _dbOrTx?: unknown) => {
  if (ownerError) throw ownerError;
});
type Item = { id: string; date: string; count: number; breedId: string | null; notes: string | null };
let pageRows: Item[] = [];
const getFlockLogPage = mock(async (..._args: unknown[]) => pageRows);
const ownLog = { id: "l1", date: "2026-12-01", count: 4, flockId: "f1", breedId: null, notes: null };
let deleted: (typeof ownLog)[] = [];
const deleteLog = mock(async (..._args: unknown[]) => deleted);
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
const createLogRepo = mock(async (..._args: unknown[]) => []);
let ownedFlockId: string | null = "f1";
const getOwnedLogFlockId = mock(async (..._args: unknown[]) => ownedFlockId);
let updated: (typeof ownLog)[] = [];
const updateLogRepo = mock(async (..._args: unknown[]) => updated);
mock.module("../data/logs.repository", () => ({
  getFlockLogPage,
  deleteLog,
  createLog: createLogRepo,
  getOwnedLogFlockId,
  updateLog: updateLogRepo,
}));
const breedFlocks: Record<string, string> = { b1: "f1", b2: "f2" };
const getBreedFlockId = mock(async (_db: unknown, id: string) => breedFlocks[id] ?? null);
mock.module("../data/breeds.repository", () => ({ getBreedFlockId }));
mock.module("../data/flocks.repository", () => ({}));
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const service = await import("./logs.service");

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return (error as TRPCError).code;
}

const rows = (n: number): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `l${i}`, date: "2026-12-01", count: 1, breedId: null, notes: null }));

describe("logs service getFlockLogPage", () => {
  beforeEach(() => {
    ownerError = null;
    pageRows = [];
    assertFlockOwner.mockClear();
    getFlockLogPage.mockClear();
  });

  test("NOT_FOUND propagates and the repository is not called", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(await code(service.getFlockLogPage({ userId: "u1", flockId: "f1", cursor: 0 }))).toBe(
      "NOT_FOUND",
    );
    expect(getFlockLogPage).not.toHaveBeenCalled();
  });

  test("cursor 0 reads offset 0, limit 26", async () => {
    await service.getFlockLogPage({ userId: "u1", flockId: "f1", cursor: 0 });
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1"]);
    expect(getFlockLogPage.mock.calls[0]?.slice(1)).toEqual(["f1", 0, 26]);
  });

  test("cursor 2 reads offset 50", async () => {
    await service.getFlockLogPage({ userId: "u1", flockId: "f1", cursor: 2 });
    expect(getFlockLogPage.mock.calls[0]?.slice(1)).toEqual(["f1", 50, 26]);
  });

  test("26 rows at cursor 2 give 25 items and next cursor 3", async () => {
    pageRows = rows(26);
    const page = await service.getFlockLogPage({ userId: "u1", flockId: "f1", cursor: 2 });
    expect(page.items).toEqual(rows(25));
    expect(page.nextCursor).toBe(3);
  });

  test("fewer rows end the pages", async () => {
    pageRows = rows(4);
    const page = await service.getFlockLogPage({ userId: "u1", flockId: "f1", cursor: 0 });
    expect(page).toEqual({ items: rows(4), nextCursor: null });
  });
});

describe("logs service deleteLog", () => {
  beforeEach(() => {
    deleted = [];
    lockError = null;
    deleteLog.mockClear();
    executeWithRetry.mockClear();
    withUserWriteLock.mockClear();
  });

  test("the repository receives the lock's transaction, the log id and the user id", async () => {
    deleted = [ownLog];
    await service.deleteLog("l1", "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(deleteLog.mock.calls[0]).toEqual([fakeTx, "l1", "u1"]);
  });

  test("a refused lock is FORBIDDEN and nothing is deleted", async () => {
    lockError = forbidden();
    expect(await code(service.deleteLog("l1", "u1"))).toBe("FORBIDDEN");
    expect(deleteLog).not.toHaveBeenCalled();
  });

  test("an own entry is deleted and returned", async () => {
    deleted = [ownLog];
    expect(await service.deleteLog("l1", "u1")).toEqual(ownLog);
  });

  test("another user's entry or a missing id is NOT_FOUND, without a retry", async () => {
    deleted = [];
    expect(await code(service.deleteLog("l1", "u1"))).toBe("NOT_FOUND");
    expect(deleteLog).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
  });
});

describe("logs service createLog", () => {
  const input = { flockId: "f1", date: "2026-12-01", count: 4 };

  beforeEach(() => {
    ownerError = null;
    lockError = null;
    assertFlockOwner.mockClear();
    createLogRepo.mockClear();
    withUserWriteLock.mockClear();
  });

  test("another user's flock is NOT_FOUND and nothing is inserted", async () => {
    ownerError = new TRPCError({ code: "NOT_FOUND" });
    expect(await code(service.createLog(input, "u2"))).toBe("NOT_FOUND");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u2", fakeTx]);
    expect(createLogRepo).not.toHaveBeenCalled();
  });

  test("runs under the owner's lock: the check and the insert get its transaction", async () => {
    getBreedFlockId.mockClear();
    await service.createLog({ ...input, breedId: "b1" }, "u1");
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1", fakeTx]);
    expect(getBreedFlockId.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(createLogRepo.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock is FORBIDDEN and nothing is inserted", async () => {
    lockError = forbidden();
    expect(await code(service.createLog(input, "u1"))).toBe("FORBIDDEN");
    expect(createLogRepo).not.toHaveBeenCalled();
  });

  test("a breed from another flock is NOT_FOUND", async () => {
    expect(await code(service.createLog({ ...input, breedId: "b2" }, "u1"))).toBe("NOT_FOUND");
    expect(createLogRepo).not.toHaveBeenCalled();
  });

  test("an unknown breed is NOT_FOUND", async () => {
    expect(await code(service.createLog({ ...input, breedId: "nope" }, "u1"))).toBe("NOT_FOUND");
    expect(createLogRepo).not.toHaveBeenCalled();
  });

  test("the owner logs with their flock's breed; extra fields are dropped", async () => {
    await service.createLog({ ...input, breedId: "b1", notes: "n", id: "x" } as never, "u1");
    const row = createLogRepo.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(row).toMatchObject({ flockId: "f1", count: 4, breedId: "b1", notes: "n" });
    expect(row.id).not.toBe("x");
  });

  test("no breed needs no breed lookup", async () => {
    getBreedFlockId.mockClear();
    await service.createLog(input, "u1");
    expect(getBreedFlockId).not.toHaveBeenCalled();
    expect(createLogRepo).toHaveBeenCalledTimes(1);
  });
});

describe("logs service updateLog", () => {
  const input = { id: "l1", date: "2026-12-02", count: 6, breedId: null as string | null, notes: "" };
  const updatedRow = { ...ownLog, date: "2026-12-02", count: 6 };

  beforeEach(() => {
    ownedFlockId = "f1";
    updated = [updatedRow];
    getOwnedLogFlockId.mockClear();
    updateLogRepo.mockClear();
    getBreedFlockId.mockClear();
    executeWithRetry.mockClear();
    withUserWriteLock.mockClear();
    lockError = null;
  });

  test("a log the user doesn't own (or a missing id) is NOT_FOUND and nothing is updated", async () => {
    ownedFlockId = null;
    expect(await code(service.updateLog(input, "u1"))).toBe("NOT_FOUND");
    expect(getOwnedLogFlockId.mock.calls[0]).toEqual([fakeTx, "l1", "u1"]);
    expect(updateLogRepo).not.toHaveBeenCalled();
  });

  test("runs under the owner's lock: the check and the update get its transaction", async () => {
    await service.updateLog({ ...input, breedId: "b1" }, "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(getBreedFlockId.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(updateLogRepo.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock is FORBIDDEN and nothing is updated", async () => {
    lockError = forbidden();
    expect(await code(service.updateLog(input, "u1"))).toBe("FORBIDDEN");
    expect(getOwnedLogFlockId).not.toHaveBeenCalled();
    expect(updateLogRepo).not.toHaveBeenCalled();
  });

  test("a breed of another flock is NOT_FOUND and nothing is updated", async () => {
    expect(await code(service.updateLog({ ...input, breedId: "b2" }, "u1"))).toBe("NOT_FOUND");
    expect(updateLogRepo).not.toHaveBeenCalled();
  });

  test("an unknown breed is NOT_FOUND", async () => {
    expect(await code(service.updateLog({ ...input, breedId: "nope" }, "u1"))).toBe("NOT_FOUND");
    expect(updateLogRepo).not.toHaveBeenCalled();
  });

  test("a breed of the log's own flock is accepted", async () => {
    await service.updateLog({ ...input, breedId: "b1" }, "u1");
    expect(updateLogRepo.mock.calls[0]?.[3]).toMatchObject({ breedId: "b1" });
  });

  test("an empty update result is NOT_FOUND, without a retry", async () => {
    updated = [];
    expect(await code(service.updateLog(input, "u1"))).toBe("NOT_FOUND");
    expect(updateLogRepo).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
  });

  test("notes are trimmed; blank notes become null", async () => {
    await service.updateLog({ ...input, notes: "  hi " }, "u1");
    expect(updateLogRepo.mock.calls[0]?.[3]).toMatchObject({ notes: "hi" });
    await service.updateLog({ ...input, notes: "   " }, "u1");
    expect(updateLogRepo.mock.calls[1]?.[3]).toMatchObject({ notes: null });
  });

  test("no breed needs no breed lookup; the repository gets ids, user and only the edit fields", async () => {
    await service.updateLog({ ...input, flockId: "f9", userId: "u2" } as never, "u1");
    expect(getBreedFlockId).not.toHaveBeenCalled();
    expect(updateLogRepo.mock.calls[0]?.slice(1)).toEqual([
      "l1",
      "u1",
      { date: "2026-12-02", count: 6, breedId: null, notes: null },
    ]);
  });

  test("the updated row is returned", async () => {
    expect(await service.updateLog(input, "u1")).toEqual(updatedRow);
  });
});

