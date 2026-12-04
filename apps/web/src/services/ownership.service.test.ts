import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

const breeds: Record<string, { id: string; flockId: string }> = { b1: { id: "b1", flockId: "f1" } };
const notifications: Record<string, { id: string; userId: string }> = {
  n1: { id: "n1", userId: "u1" },
};
const flockOwners: Record<string, string> = { f1: "u1" };

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("../data/ownership.repository", () => ({
  getBreedRef: async (_db: unknown, id: string) => breeds[id],
  getNotificationRef: async (_db: unknown, id: string) => notifications[id],
}));
const assertFlockOwner = mock(async (flockId: string, userId: string, _dbOrTx?: unknown) => {
  if (flockOwners[flockId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const { assertBreedOwner, assertNotificationOwner, ownsFlock } = await import(
  "./ownership.service"
);

async function notFound(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe("NOT_FOUND");
}

beforeEach(() => assertFlockOwner.mockClear());

describe("assertBreedOwner", () => {
  test("missing breed is NOT_FOUND", () => notFound(assertBreedOwner("nope", "u1")));
  test("breed in another user's flock is NOT_FOUND", () => notFound(assertBreedOwner("b1", "u2")));
  test("breed in the user's flock passes", async () => {
    await assertBreedOwner("b1", "u1");
    expect(assertFlockOwner.mock.calls[0]?.slice(0, 2)).toEqual(["f1", "u1"]);
  });
  test("a given transaction is used for both reads", async () => {
    const tx = { tx: true };
    await assertBreedOwner("b1", "u1", tx as never);
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1", tx]);
  });
});

describe("assertNotificationOwner", () => {
  test("missing notification is NOT_FOUND", () => notFound(assertNotificationOwner("nope", "u1")));
  test("another user's notification is NOT_FOUND", () =>
    notFound(assertNotificationOwner("n1", "u2")));
  test("own notification passes", async () => {
    await assertNotificationOwner("n1", "u1");
  });
});

describe("ownsFlock", () => {
  test("true for the owner", async () => {
    expect(await ownsFlock("f1", "u1")).toBe(true);
  });
  test("false for another user or a missing flock", async () => {
    expect(await ownsFlock("f1", "u2")).toBe(false);
    expect(await ownsFlock("missing", "u1")).toBe(false);
  });
  test("other errors propagate", async () => {
    assertFlockOwner.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    await expect(ownsFlock("f1", "u1")).rejects.toThrow("db down");
  });
});
