import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

type FlockRow = { id: string; userId: string; deleted: boolean | null } | undefined;

let row: FlockRow;
const getFlockBasic = mock(async (_db: unknown, _flockId: string) => row);

// Stub the database and the repository so the service runs without a connection.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ withTransaction: async () => undefined }));
mock.module("../data/flocks.repository", () => ({ getFlockBasic }));

const { assertFlockOwner } = await import("./flocks.service");

async function notFound(promise: Promise<void>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  expect((error as TRPCError).code).toBe("NOT_FOUND");
}

describe("assertFlockOwner", () => {
  beforeEach(() => {
    row = undefined;
    getFlockBasic.mockClear();
  });

  test("a missing flock is NOT_FOUND", async () => {
    await notFound(assertFlockOwner("f1", "u1"));
    expect(getFlockBasic.mock.calls[0]?.[1]).toBe("f1");
  });

  test("a deleted flock is NOT_FOUND", async () => {
    row = { id: "f1", userId: "u1", deleted: true };
    await notFound(assertFlockOwner("f1", "u1"));
  });

  test("another user's flock is NOT_FOUND", async () => {
    row = { id: "f1", userId: "u2", deleted: false };
    await notFound(assertFlockOwner("f1", "u1"));
  });

  test("the user's own flock passes", async () => {
    row = { id: "f1", userId: "u1", deleted: false };
    await expect(assertFlockOwner("f1", "u1")).resolves.toBeUndefined();
    row = { id: "f1", userId: "u1", deleted: null };
    await expect(assertFlockOwner("f1", "u1")).resolves.toBeUndefined();
  });
});
