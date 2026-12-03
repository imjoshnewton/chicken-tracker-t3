import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

// Flocks owned by u1; anything else is another user's (or missing).
const owned = new Set(["f1", "f2"]);
const assertFlockOwner = mock(async (flockId: string, userId: string, _dbOrTx?: unknown) => {
  if (userId !== "u1" || !owned.has(flockId)) throw new TRPCError({ code: "NOT_FOUND" });
});
// Stored flock of each breed.
let breedFlocks: Record<string, string> = {};
const getBreedFlockId = mock(async (_db: unknown, breedId: string) => breedFlocks[breedId] ?? null);
const createBreed = mock(async (..._args: unknown[]) => undefined);
const updateBreed = mock(async (..._args: unknown[]) => undefined);
const deleteBreed = mock(async (..._args: unknown[]) => undefined);

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ withTransaction: async () => undefined }));
// The user lock as a recorder: it runs the callback on `fakeTx`, or refuses with `lockError`.
const fakeTx = { tx: "fake" };
let lockError: unknown = null;
const withUserWriteLock = mock(async (_db: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => {
  if (lockError) throw lockError;
  return fn(fakeTx);
});
mock.module("../data/user-lock", () => ({ withUserWriteLock }));
const forbidden = () => new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
mock.module("../data/breeds.repository", () => ({
  getBreedFlockId,
  createBreed,
  updateBreed,
  deleteBreed,
}));
mock.module("../data/flocks.repository", () => ({}));
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const breedsService = await import("./breeds.service");

async function notFound(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe("NOT_FOUND");
}

const newBreed = { name: "Ruby", breed: "Rhode Island Red", count: 3, averageProduction: 0.8 };
const edit = (flockId: string, id = "b1") => ({
  id,
  name: "Ruby",
  breed: "Rhode Island Red",
  description: "",
  count: 4,
  averageProduction: 0.8,
  imageUrl: "https://x/ruby.jpg",
  flockId,
});

beforeEach(() => {
  breedFlocks = { b1: "f1", b9: "f9" };
  assertFlockOwner.mockClear();
  getBreedFlockId.mockClear();
  createBreed.mockClear();
  updateBreed.mockClear();
  deleteBreed.mockClear();
  withUserWriteLock.mockClear();
  lockError = null;
});

describe("createBreed", () => {
  test("another user's flock is NOT_FOUND and nothing is written", async () => {
    await notFound(breedsService.createBreed({ ...newBreed, flockId: "f9" }, "u1"));
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f9", "u1", fakeTx]);
    expect(createBreed).not.toHaveBeenCalled();
  });

  test("the owner's flock gets the breed", async () => {
    await breedsService.createBreed({ ...newBreed, flockId: "f1" }, "u1");
    expect(createBreed).toHaveBeenCalledTimes(1);
    expect(createBreed.mock.calls[0]?.[1]).toMatchObject({ ...newBreed, flockId: "f1" });
  });
});

describe("updateBreed", () => {
  test("a missing breed is NOT_FOUND and nothing is written", async () => {
    await notFound(breedsService.updateBreed(edit("f1", "missing"), "u1"));
    expect(updateBreed).not.toHaveBeenCalled();
  });

  test("a breed in another user's flock is NOT_FOUND and nothing is written", async () => {
    await notFound(breedsService.updateBreed(edit("f9", "b9"), "u1"));
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f9", "u1", fakeTx]);
    expect(updateBreed).not.toHaveBeenCalled();
  });

  test("moving a breed to another flock is NOT_FOUND even when both are the caller's", async () => {
    await notFound(breedsService.updateBreed(edit("f2"), "u1"));
    expect(updateBreed).not.toHaveBeenCalled();
  });

  test("the owner's breed in its own flock is updated with the input", async () => {
    const input = edit("f1");
    await breedsService.updateBreed(input, "u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1", fakeTx]);
    expect(updateBreed).toHaveBeenCalledTimes(1);
    expect(updateBreed.mock.calls[0]?.[1]).toEqual(input);
  });
});

describe("deleteBreed", () => {
  test("a missing breed is NOT_FOUND and nothing is written", async () => {
    await notFound(breedsService.deleteBreed("missing", "u1"));
    expect(deleteBreed).not.toHaveBeenCalled();
  });

  test("a breed in another user's flock is NOT_FOUND and nothing is written", async () => {
    await notFound(breedsService.deleteBreed("b9", "u1"));
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f9", "u1", fakeTx]);
    expect(deleteBreed).not.toHaveBeenCalled();
  });

  test("the owner's breed is deleted", async () => {
    await breedsService.deleteBreed("b1", "u1");
    expect(deleteBreed).toHaveBeenCalledTimes(1);
    expect(deleteBreed.mock.calls[0]?.[1]).toBe("b1");
  });
});

describe("the user's write lock", () => {
  test("createBreed: the lock is the owner's; the check and the insert get its transaction", async () => {
    await breedsService.createBreed({ ...newBreed, flockId: "f1" }, "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(assertFlockOwner.mock.calls[0]?.[2]).toBe(fakeTx);
    expect(createBreed.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("updateBreed: the breed lookup and the update get its transaction", async () => {
    await breedsService.updateBreed(edit("f1"), "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(getBreedFlockId.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(updateBreed.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("deleteBreed: the delete gets its transaction", async () => {
    await breedsService.deleteBreed("b1", "u1");
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(deleteBreed.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock is FORBIDDEN and nothing is written", async () => {
    lockError = forbidden();
    for (const run of [
      () => breedsService.createBreed({ ...newBreed, flockId: "f1" }, "u1"),
      () => breedsService.updateBreed(edit("f1"), "u1"),
      () => breedsService.deleteBreed("b1", "u1"),
    ]) {
      await expect(run()).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(createBreed).not.toHaveBeenCalled();
    expect(updateBreed).not.toHaveBeenCalled();
    expect(deleteBreed).not.toHaveBeenCalled();
  });
});
