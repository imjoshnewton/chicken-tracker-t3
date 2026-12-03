import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

let ownerError: unknown = null;
const assertFlockOwner = mock(async (_flockId: string, _userId: string) => {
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
mock.module("../data/logs.repository", () => ({ getFlockLogPage, deleteLog }));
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
    deleteLog.mockClear();
    executeWithRetry.mockClear();
  });

  test("the repository receives the log id and the user id", async () => {
    deleted = [ownLog];
    await service.deleteLog("l1", "u1");
    expect(deleteLog.mock.calls[0]?.slice(1)).toEqual(["l1", "u1"]);
  });

  test("an own entry is deleted and returned", async () => {
    deleted = [ownLog];
    expect(await service.deleteLog("l1", "u1")).toEqual(ownLog);
  });

  test("another user's entry or a missing id is NOT_FOUND, without a retry", async () => {
    deleted = [];
    expect(await code(service.deleteLog("l1", "u1"))).toBe("NOT_FOUND");
    expect(deleteLog).toHaveBeenCalledTimes(1);
    expect(executeWithRetry).toHaveBeenCalledTimes(1);
  });
});
