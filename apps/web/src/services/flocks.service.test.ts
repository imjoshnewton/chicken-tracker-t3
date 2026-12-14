import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { TRPCError } from "@trpc/server";

type FlockRow = { id: string; userId: string; deleted: boolean | null } | undefined;

let row: FlockRow;
const getFlockBasic = mock(async (_db: unknown, _flockId: string) => row);

// Stub the database and the repository so the service runs without a connection.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
}));
// The user lock as a recorder: it runs the callback on `fakeTx`, or refuses with `lockError`.
const fakeTx = { tx: "fake" };
let lockError: unknown = null;
const withUserWriteLock = mock(async (_db: unknown, _userId: string, fn: (tx: unknown) => Promise<unknown>) => {
  if (lockError) throw lockError;
  return fn(fakeTx);
});
mock.module("../data/user-lock", () => ({ withUserWriteLock }));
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
const getFlockById = mock(async (_db: unknown, _flockId: string) => ({ id: "f1", breeds: [] }));
const getFlockTasks = mock(async (_db: unknown, _flockId: string) => []);
let zipRow: { zip: string | null } | undefined;
const getFlockZipRepo = mock(async (_db: unknown, _flockId: string, _userId: string) => zipRow);
const updateFlockRepo = mock(async (_tx: unknown, id: string, _data: unknown) => [{ id }]);
const createFlockRepo = mock(async (_tx: unknown, data: { id: string }) => [data]);
let deletedFlock: { id: string; userId: string } | null = null;
const deleteFlockRepo = mock(async (_tx: unknown, _flockId: string, _userId: string) => deletedFlock);
let stateRows: { id: string; name: string; deleted: boolean | null }[] = [];
const getFlockStatesByUserId = mock(async (_db: unknown, _userId: string) => stateRows);
mock.module("../data/flocks.repository", () => ({
  getFlockBasic,
  getFlockStatesByUserId,
  getFlockBreeds: getFlockBreedsRepo,
  getFlockById,
  getFlockTasks,
  getFlockZip: getFlockZipRepo,
  updateFlock: updateFlockRepo,
  createFlock: createFlockRepo,
  deleteFlock: deleteFlockRepo,
}));

// The photo bucket: its objects and every storage call, in order (shared with the delete's events).
const events: string[] = [];
let bucketObjects = new Map<string, unknown>();
let storeConfigured = true;
let recordWriteFails = false;
let sweepFails = false;
const store = {
  writeJson: mock(async (path: string, value: unknown) => {
    if (recordWriteFails) throw new Error("bucket down");
    events.push(`record:${path}`);
    bucketObjects.set(path, structuredClone(value));
  }),
  deletePrefix: mock(async (prefix: string) => {
    if (sweepFails) throw new Error("sweep failed");
    events.push(`sweep:${prefix}`);
    for (const path of [...bucketObjects.keys()]) if (path.startsWith(prefix)) bucketObjects.delete(path);
  }),
  deleteObject: mock(async (path: string) => {
    events.push(`drop:${path}`);
    bucketObjects.delete(path);
  }),
};
mock.module("@lib/firebase-admin", () => ({ photoStore: async () => (storeConfigured ? store : null) }));

const { assertFlockOwner, getUserFlockStates, getFlockBreeds, getFlockWithTasks, getFlockLocation, updateFlock, createFlock, deleteFlock } = await import(
  "./flocks.service"
);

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

describe("getFlockWithTasks", () => {
  beforeEach(() => {
    getFlockBasic.mockClear();
    getFlockById.mockClear();
    getFlockTasks.mockClear();
  });

  test("another user's flock is NOT_FOUND and nothing is read", async () => {
    row = { id: "f2", userId: "u2", deleted: false };
    await notFound(getFlockWithTasks("f2", "u1"));
    expect(getFlockBasic.mock.calls[0]?.[1]).toBe("f2");
    expect(getFlockById).not.toHaveBeenCalled();
    expect(getFlockTasks).not.toHaveBeenCalled();
  });

  test("the owner's flock is read with its tasks", async () => {
    row = { id: "f1", userId: "u1", deleted: false };
    const result = await getFlockWithTasks("f1", "u1");
    expect(getFlockById.mock.calls[0]?.[1]).toBe("f1");
    expect(getFlockTasks.mock.calls[0]?.[1]).toBe("f1");
    expect(result.flockData?.id).toBe("f1");
    expect(result.taskData).toEqual([]);
  });
});

describe("getFlockLocation", () => {
  beforeEach(() => {
    getFlockZipRepo.mockClear();
  });

  test("returns the stored ZIP, scoped to the user", async () => {
    zipRow = { zip: "15301" };
    await expect(getFlockLocation("f1", "u1")).resolves.toEqual({ zip: "15301" });
    expect(getFlockZipRepo.mock.calls[0]?.slice(1)).toEqual(["f1", "u1"]);
  });

  test("an unset ZIP is an empty string", async () => {
    zipRow = { zip: null };
    await expect(getFlockLocation("f1", "u1")).resolves.toEqual({ zip: "" });
  });

  test("a flock the user doesn't own is 'Flock not found'", async () => {
    zipRow = undefined;
    await expect(getFlockLocation("f2", "u1")).rejects.toThrow("Flock not found");
  });
});

describe("updateFlock", () => {
  const data = { name: "Coop", description: "", type: "chicken", imageUrl: "https://x/y.jpg" };

  beforeEach(() => {
    getFlockBasic.mockClear();
    updateFlockRepo.mockClear();
  });

  test("passes the ZIP to the repository", async () => {
    row = { id: "f1", userId: "u1", deleted: false };
    await updateFlock("f1", "u1", { ...data, zip: "15301" });
    expect(updateFlockRepo.mock.calls[0]?.[2]).toMatchObject({ zip: "15301" });
  });

  test("another user's flock is NOT_FOUND and nothing is written", async () => {
    row = { id: "f2", userId: "u2", deleted: false };
    await notFound(updateFlock("f2", "u1", data));
    expect(updateFlockRepo).not.toHaveBeenCalled();
  });

  test("a deleted or missing flock is NOT_FOUND and nothing is written", async () => {
    row = undefined;
    await notFound(updateFlock("f2", "u1", data));
    row = { id: "f2", userId: "u1", deleted: true };
    await notFound(updateFlock("f2", "u1", data));
    expect(updateFlockRepo).not.toHaveBeenCalled();
  });

  test("runs under the owner's lock: the check and the write get the lock's transaction", async () => {
    row = { id: "f1", userId: "u1", deleted: false };
    withUserWriteLock.mockClear();
    await updateFlock("f1", "u1", data);
    expect(withUserWriteLock).toHaveBeenCalledTimes(1);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(getFlockBasic.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(updateFlockRepo.mock.calls[0]?.[0]).toBe(fakeTx);
  });

  test("a refused lock (tombstoned account) is FORBIDDEN and nothing is written", async () => {
    row = { id: "f1", userId: "u1", deleted: false };
    lockError = new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
    try {
      await expect(updateFlock("f1", "u1", data)).rejects.toMatchObject({ code: "FORBIDDEN" });
    } finally {
      lockError = null;
    }
    expect(updateFlockRepo).not.toHaveBeenCalled();
  });

  test("the owner's flock is updated with the input unchanged", async () => {
    row = { id: "f1", userId: "u1", deleted: false };
    const result = await updateFlock("f1", "u1", data);
    expect(updateFlockRepo).toHaveBeenCalledTimes(1);
    expect(updateFlockRepo.mock.calls[0]?.[1]).toBe("f1");
    expect(updateFlockRepo.mock.calls[0]?.[2]).toEqual(data);
    expect(result?.id).toBe("f1");
  });
});

describe("getUserFlockStates", () => {
  test.each([
    ["active and legacy-null rows are active", [{ deleted: false }, { deleted: null }], ["f0", "f1"]],
    ["deleted-only rows have none active", [{ deleted: true }], []],
    ["mixed rows keep the active one", [{ deleted: true }, { deleted: false }], ["f1"]],
    ["no rows", [], []],
  ] as const)("%s", async (_name, rows, expectedActive) => {
    stateRows = rows.map((r, i) => ({ id: `f${i}`, name: `Flock ${i}`, deleted: r.deleted }));
    getFlockStatesByUserId.mockClear();
    const result = await getUserFlockStates("u1");
    expect(result.activeFlockIds).toEqual([...expectedActive]);
    // The shell offers exactly the active flocks, from the same single read and the same filter.
    expect(result.flocks.map((f) => f.id)).toEqual([...expectedActive]);
    expect(result.flocks.every((f) => f.name === `Flock ${f.id.slice(1)}`)).toBe(true);
    expect(getFlockStatesByUserId).toHaveBeenCalledTimes(1);
    expect(getFlockStatesByUserId.mock.calls[0]?.[1]).toBe("u1");
  });
});

describe("createFlock", () => {
  const data = { name: "Coop", description: "", type: "chicken", imageUrl: null, userId: "u1" };

  beforeEach(() => {
    lockError = null;
    withUserWriteLock.mockClear();
    createFlockRepo.mockClear();
  });

  test("inserts under the owner's lock on its transaction", async () => {
    const result = await createFlock(data);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(createFlockRepo.mock.calls[0]?.[0]).toBe(fakeTx);
    expect(createFlockRepo.mock.calls[0]?.[1]).toMatchObject({ name: "Coop", userId: "u1" });
    expect(result?.id).toEqual(expect.any(String));
  });

  test("a refused lock is FORBIDDEN and nothing is inserted", async () => {
    lockError = new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
    await expect(createFlock(data)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(createFlockRepo).not.toHaveBeenCalled();
  });
});

describe("deleteFlock", () => {
  beforeEach(() => {
    lockError = null;
    deletedFlock = null;
    row = undefined;
    events.length = 0;
    bucketObjects = new Map();
    storeConfigured = true;
    recordWriteFails = false;
    sweepFails = false;
    withUserWriteLock.mockClear();
    deleteFlockRepo.mockClear();
    deleteFlockRepo.mockImplementation(async () => {
      events.push("delete");
      return deletedFlock;
    });
  });

  const owned = () => {
    row = { id: "f1", userId: "u1", deleted: null };
    deletedFlock = { id: "f1", userId: "u1" };
    // The exporter already wrote two months for this flock; another flock's image must stay.
    bucketObjects.set("summary-images/f1112026.png", "png");
    bucketObjects.set("summary-images/f1122026.png", "png");
    bucketObjects.set("summary-images/f9122026.png", "png");
  };

  test("summary images: recorded under the owner before the delete, swept after it, then the record dropped", async () => {
    owned();
    await deleteFlock("f1", "u1");
    expect(events).toEqual([
      "record:flock-deletions/u1/f1.json",
      "delete",
      "sweep:summary-images/f1",
      "drop:flock-deletions/u1/f1.json",
    ]);
    expect([...bucketObjects.keys()]).toEqual(["summary-images/f9122026.png"]);
  });

  test("the record names the owner, the flock and its summary-image prefix", async () => {
    owned();
    sweepFails = true;
    await deleteFlock("f1", "u1");
    expect(bucketObjects.get("flock-deletions/u1/f1.json")).toEqual({
      userId: "u1",
      flockId: "f1",
      prefixes: ["summary-images/f1"],
    });
  });

  test("a failed sweep still deletes the flock; the record stays for the account deletion", async () => {
    owned();
    sweepFails = true;
    expect(await deleteFlock("f1", "u1")).toEqual(deletedFlock as never);
    expect(bucketObjects.has("flock-deletions/u1/f1.json")).toBe(true);
    expect(events).not.toContain("drop:flock-deletions/u1/f1.json");
  });

  test("the record failing to write is logged; the delete and the sweep still go ahead", async () => {
    owned();
    recordWriteFails = true;
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await deleteFlock("f1", "u1")).toEqual(deletedFlock as never);
      expect(deleteFlockRepo).toHaveBeenCalledTimes(1);
      expect(events).toEqual(["delete", "sweep:summary-images/f1", "drop:flock-deletions/u1/f1.json"]);
      expect([...bucketObjects.keys()]).toEqual(["summary-images/f9122026.png"]);
      expect(warn).toHaveBeenCalledWith("flock_summary_record_failed", { flockId: "f1", error: "Error: bucket down" });
    } finally {
      warn.mockRestore();
    }
  });

  test("the ownership lookup failing is logged: the delete goes ahead, nothing is swept", async () => {
    owned();
    getFlockBasic.mockImplementationOnce(async () => {
      throw new Error("db blip");
    });
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await deleteFlock("f1", "u1")).toEqual(deletedFlock as never);
      expect(events).toEqual(["delete"]);
      expect(warn.mock.calls[0]?.[0]).toBe("flock_summary_record_failed");
    } finally {
      warn.mockRestore();
    }
  });

  test("a stalled record write is cut off at the deadline: logged, and the delete still runs", async () => {
    owned();
    store.writeJson.mockImplementationOnce(() => new Promise<never>(() => {}));
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const started = Date.now();
      expect(await deleteFlock("f1", "u1", { storageTimeoutMs: 20 })).toEqual(deletedFlock as never);
      expect(Date.now() - started).toBeLessThan(1000);
      expect(events).toEqual(["delete", "sweep:summary-images/f1", "drop:flock-deletions/u1/f1.json"]);
      expect(warn.mock.calls[0]?.[0]).toBe("flock_summary_record_failed");
      expect(String((warn.mock.calls[0]?.[1] as { error: string }).error)).toMatch(/timed out/);
    } finally {
      warn.mockRestore();
    }
  });

  test("a stalled sweep is cut off at the deadline: success returned, the record kept, logged", async () => {
    owned();
    store.deletePrefix.mockImplementationOnce(() => new Promise<never>(() => {}));
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const started = Date.now();
      expect(await deleteFlock("f1", "u1", { storageTimeoutMs: 20 })).toEqual(deletedFlock as never);
      expect(Date.now() - started).toBeLessThan(1000);
      expect(bucketObjects.has("flock-deletions/u1/f1.json")).toBe(true);
      expect(events).not.toContain("drop:flock-deletions/u1/f1.json");
      expect(warn.mock.calls[0]?.[0]).toBe("flock_summary_sweep_failed");
    } finally {
      warn.mockRestore();
    }
  });

  test("the storage deadline is 5 seconds by default", async () => {
    const { FLOCK_STORAGE_TIMEOUT_MS } = await import("./flocks.service");
    expect(FLOCK_STORAGE_TIMEOUT_MS).toBe(5_000);
  });

  test("no bucket configured: the flock is deleted with nothing recorded", async () => {
    owned();
    storeConfigured = false;
    expect(await deleteFlock("f1", "u1")).toEqual(deletedFlock as never);
    expect(events).toEqual(["delete"]);
  });

  test("another user's flock records nothing for the caller", async () => {
    row = { id: "f2", userId: "u2", deleted: null };
    await expect(deleteFlock("f2", "u1")).rejects.toThrow("Could not find flock.");
    expect(events).toEqual(["delete"]);
  });

  test("deletes the owner's flock under their lock, scoped to them", async () => {
    deletedFlock = { id: "f1", userId: "u1" };
    expect(await deleteFlock("f1", "u1")).toEqual(deletedFlock as never);
    expect(withUserWriteLock.mock.calls[0]?.[1]).toBe("u1");
    expect(deleteFlockRepo.mock.calls[0]).toEqual([fakeTx, "f1", "u1"]);
  });

  test("another user's (or a missing) flock is 'Could not find flock.'", async () => {
    deletedFlock = null;
    await expect(deleteFlock("f2", "u1")).rejects.toThrow("Could not find flock.");
    expect(deleteFlockRepo.mock.calls[0]).toEqual([fakeTx, "f2", "u1"]);
  });

  test("a refused lock is FORBIDDEN and nothing is deleted", async () => {
    lockError = new TRPCError({ code: "FORBIDDEN", message: "ACCOUNT_DELETION_PENDING" });
    await expect(deleteFlock("f1", "u1")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(deleteFlockRepo).not.toHaveBeenCalled();
  });
});
