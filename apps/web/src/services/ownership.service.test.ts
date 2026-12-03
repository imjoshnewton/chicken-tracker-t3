import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

const tasks: Record<string, { id: string; flockId: string }> = { t1: { id: "t1", flockId: "f1" } };
const breeds: Record<string, { id: string; flockId: string }> = { b1: { id: "b1", flockId: "f1" } };
const notifications: Record<string, { id: string; userId: string }> = {
  n1: { id: "n1", userId: "u1" },
};
const flockOwners: Record<string, string> = { f1: "u1" };

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("../data/ownership.repository", () => ({
  getTaskRef: async (_db: unknown, id: string) => tasks[id],
  getBreedRef: async (_db: unknown, id: string) => breeds[id],
  getNotificationRef: async (_db: unknown, id: string) => notifications[id],
}));
const assertFlockOwner = mock(async (flockId: string, userId: string) => {
  if (flockOwners[flockId] !== userId) throw new TRPCError({ code: "NOT_FOUND" });
});
mock.module("./flocks.service", () => ({ assertFlockOwner }));

const { assertTaskOwner, assertBreedOwner, assertNotificationOwner } = await import(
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

describe("assertTaskOwner", () => {
  test("missing task is NOT_FOUND", () => notFound(assertTaskOwner("nope", "u1")));
  test("task in another user's flock is NOT_FOUND", () => notFound(assertTaskOwner("t1", "u2")));
  test("task in the user's flock passes", async () => {
    await assertTaskOwner("t1", "u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1"]);
  });
});

describe("assertBreedOwner", () => {
  test("missing breed is NOT_FOUND", () => notFound(assertBreedOwner("nope", "u1")));
  test("breed in another user's flock is NOT_FOUND", () => notFound(assertBreedOwner("b1", "u2")));
  test("breed in the user's flock passes", async () => {
    await assertBreedOwner("b1", "u1");
    expect(assertFlockOwner.mock.calls[0]).toEqual(["f1", "u1"]);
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
