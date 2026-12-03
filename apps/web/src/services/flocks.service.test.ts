import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";

type FlockRow = { id: string; userId: string; deleted: boolean | null } | undefined;

let row: FlockRow;
const getFlockBasic = mock(async (_db: unknown, _flockId: string) => row);

// Stub the database and the repository so the service runs without a connection.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({ withTransaction: async () => undefined }));
type BreedRow = {
  id: string;
  name: string | null;
  breed: string;
  count: number;
  averageProduction: number;
  deleted: boolean;
};
let breedRows: BreedRow[] = [];
const getFlockBreedsRepo = mock(
  async (_db: unknown, _flockId: string, _includeDeleted: boolean) => breedRows,
);
mock.module("../data/flocks.repository", () => ({
  getFlockBasic,
  getFlockBreeds: getFlockBreedsRepo,
}));

const { assertFlockOwner, getFlockBreeds } = await import("./flocks.service");

async function notFound(promise: Promise<unknown>) {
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

describe("getFlockBreeds", () => {
  beforeEach(() => {
    row = { id: "f1", userId: "u1", deleted: false };
    breedRows = [];
    getFlockBasic.mockClear();
    getFlockBreedsRepo.mockClear();
  });

  test("another user's flock is NOT_FOUND and nothing is read", async () => {
    row = { id: "f1", userId: "u2", deleted: false };
    await notFound(getFlockBreeds({ userId: "u1", flockId: "f1", includeDeleted: false }));
    expect(getFlockBreedsRepo).not.toHaveBeenCalled();
  });

  test("includeDeleted reaches the repository", async () => {
    await getFlockBreeds({ userId: "u1", flockId: "f1", includeDeleted: true });
    expect(getFlockBreedsRepo.mock.calls[0]?.[1]).toBe("f1");
    expect(getFlockBreedsRepo.mock.calls[0]?.[2]).toBe(true);
  });

  test("label is the name, or the breed when the name is empty", async () => {
    breedRows = [
      { id: "b1", name: "Ruby", breed: "Rhode Island Red", count: 3, averageProduction: 0.8, deleted: false },
      { id: "b2", name: "", breed: "Barred Rock", count: 2, averageProduction: 0.6, deleted: true },
    ];
    const result = await getFlockBreeds({ userId: "u1", flockId: "f1", includeDeleted: true });
    expect(result.map((b) => b.label)).toEqual(["Ruby", "Barred Rock"]);
    expect(result.map((b) => b.deleted)).toEqual([false, true]);
    expect(result[0]).toEqual({ id: "b1", label: "Ruby", count: 3, averageProduction: 0.8, deleted: false });
  });
});
