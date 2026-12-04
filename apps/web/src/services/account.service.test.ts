import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { APPLE_ID_MISMATCH, APPLE_REVOKE_FAILED, DELETE_ACCOUNT_FAILED } from "@flocknerd/shared";

// The deletion phases over an in-memory user table. The locks are faked with one mutex (a nested call on a
// held transaction doesn't lock again, as the real ones), and every step is recorded in `events`.

const ROOT_DB = { root: true };

type Row = {
  id: string;
  clerkId: string | null;
  secondaryClerkId: string | null;
  deletionRequestedAt: string | null;
};

const rows = new Map<string, Row>();
let events: string[] = [];
let txCounter = 0;
/** The child delete (0-based) that fails, if any. */
let failChildAt: number | null = null;

let chain: Promise<void> = Promise.resolve();
/** Awaited by the next root lock acquisition before it runs, then cleared. */
let gate: Promise<void> | null = null;

async function rootTransaction<T>(label: string, fn: (tx: { tx: number }) => Promise<T>): Promise<T> {
  const previous = chain;
  let release!: () => void;
  chain = new Promise<void>((r) => (release = r));
  await previous;
  const tx = { tx: ++txCounter };
  events.push(`open:${label}@${tx.tx}`);
  try {
    if (gate) {
      const g = gate;
      gate = null;
      await g;
    }
    return await fn(tx);
  } finally {
    events.push(`close@${tx.tx}`);
    release();
  }
}

const txName = (dbOrTx: unknown) => (dbOrTx === ROOT_DB ? "db" : String((dbOrTx as { tx: number }).tx));

const withClerkIdentityLock = mock(
  async <T,>(dbOrTx: unknown, clerkIds: string[], fn: (tx: unknown) => Promise<T>): Promise<T> => {
    const label = `clerk[${[...new Set(clerkIds)].sort().join(",")}]`;
    if (dbOrTx === ROOT_DB) return rootTransaction(label, fn);
    events.push(`join:${label}@${txName(dbOrTx)}`);
    return fn(dbOrTx);
  },
);

const withUserLock = mock(
  async <T,>(dbOrTx: unknown, userId: string, fn: (tx: unknown, row: Row | null) => Promise<T>): Promise<T> => {
    const read = (tx: unknown) => {
      const row = rows.get(userId);
      return fn(tx, row ? { ...row } : null);
    };
    if (dbOrTx === ROOT_DB) return rootTransaction(`user[${userId}]`, read);
    events.push(`join:user[${userId}]@${txName(dbOrTx)}`);
    return read(dbOrTx);
  },
);

const byClerkId = (clerkId: string) =>
  [...rows.values()].find((r) => r.clerkId === clerkId || r.secondaryClerkId === clerkId);

const findUserForDeletion = mock(async (dbOrTx: unknown, clerkId: string) => {
  events.push(`find:${clerkId}@${txName(dbOrTx)}`);
  const row = byClerkId(clerkId);
  return row ? { ...row } : undefined;
});

const findUserById = mock(async (_dbOrTx: unknown, userId: string) => {
  const row = rows.get(userId);
  return row ? { ...row } : undefined;
});

const markDeletionRequested = mock(async (dbOrTx: unknown, userId: string, nowIso: string) => {
  events.push(`tombstone@${txName(dbOrTx)}`);
  const row = rows.get(userId);
  if (!row) return null;
  row.deletionRequestedAt ??= nowIso;
  return { ...row };
});

const userChildDeletes = mock((dbOrTx: unknown, _userId: string) =>
  Array.from({ length: 9 }, (_, i) => ({
    then(resolve: (v: unknown) => void, reject: (e: unknown) => void) {
      events.push(`child${i}@${txName(dbOrTx)}`);
      if (failChildAt === i) reject(new Error(`child ${i} failed`));
      else resolve([]);
    },
  })),
);

const deleteTombstonedUser = mock(async (dbOrTx: unknown, userId: string) => {
  const row = rows.get(userId);
  if (!row?.deletionRequestedAt) return null;
  events.push(`deleteUserRow@${txName(dbOrTx)}`);
  rows.delete(userId);
  return userId;
});

mock.module("@lib/db", () => ({ db: ROOT_DB, sql: {} }));
mock.module("../data/user-lock", () => ({ withClerkIdentityLock, withUserLock }));
// The flocks each user owns (deleted or not), for the summary-image prefixes.
const ownedFlocks = new Map<string, string[]>();
const findOwnedFlockIds = mock(async (_dbOrTx: unknown, userId: string) => {
  // Gone with the final transaction's flock delete.
  return rows.has(userId) ? (ownedFlocks.get(userId) ?? []) : [];
});

mock.module("../data/account.repository", () => ({
  findOwnedFlockIds,
  findUserForDeletion,
  findUserById,
  markDeletionRequested,
  userChildDeletes,
  deleteTombstonedUser,
}));

const { createAccountService } = await import("./account.service");
const { AppleRevokeError } = await import("@lib/apple-revoke");
const { ClerkTimeoutError } = await import("@lib/clerk-admin");

// --- Fakes for Clerk, Apple and the bucket ---

const clerkUsers = new Set<string>();
const clerkFails = new Set<string>();
const appleSubs: Record<string, string[]> = {};

const clerkAdmin = {
  deleteUser: mock(async (id: string): Promise<"deleted" | "missing"> => {
    events.push(`clerk:${id}`);
    if (clerkFails.has(id)) throw new Error(`clerk ${id} down`);
    if (!clerkUsers.has(id)) return "missing";
    clerkUsers.delete(id);
    return "deleted";
  }),
  appleSubjects: mock(async (id: string) => (clerkUsers.has(id) ? (appleSubs[id] ?? []) : [])),
};

let revokeResult: () => Promise<"revoked" | "unconfigured"> = async () => "revoked";
const appleRevoker = {
  revokeCode: mock(async (_code: string, _subs: string[]) => {
    events.push("apple:revoke");
    return revokeResult();
  }),
};

const objects = new Map<string, unknown>();
let storeConfigured = true;
let markerWriteFails = false;
let prefixDeleteFails = false;
const store = {
  bucket: "b",
  stat: async () => null,
  setDownloadToken: async (_path: string, token: string) => token,
  writeJson: mock(async (path: string, value: unknown) => {
    if (markerWriteFails) throw new Error("bucket down");
    events.push(`marker:${JSON.stringify(value)}`);
    objects.set(path, structuredClone(value));
  }),
  listJson: mock(async (prefix: string) =>
    [...objects.entries()]
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, value]) => ({ path, value: structuredClone(value), updated: "2026-12-03T12:00:00.000Z" })),
  ),
  deletePrefix: mock(async (prefix: string) => {
    events.push(`sweep:${prefix}`);
    if (prefixDeleteFails) throw new Error("sweep failed");
  }),
  deleteObject: mock(async (path: string) => {
    objects.delete(path);
  }),
};

const log = mock((_event: string, _detail?: unknown) => {});
const NOW = new Date("2026-12-03T12:00:00.000Z");

const service = createAccountService({
  clerkAdmin,
  appleRevoker,
  photoStore: async () => (storeConfigured ? store : null),
  now: () => NOW,
  log,
});

function seed(row: Partial<Row> & { id: string }) {
  rows.set(row.id, { clerkId: null, secondaryClerkId: null, deletionRequestedAt: null, ...row });
  for (const id of [row.clerkId, row.secondaryClerkId]) if (id) clerkUsers.add(id);
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

async function trpcError(promise: Promise<unknown>): Promise<TRPCError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return error as TRPCError;
}

const indexOf = (prefix: string) => events.findIndex((e) => e.startsWith(prefix));
const wrote = () => events.filter((e) => /^(tombstone|clerk:|child|deleteUserRow|marker:)/.test(e));

beforeEach(() => {
  rows.clear();
  ownedFlocks.clear();
  objects.clear();
  clerkUsers.clear();
  clerkFails.clear();
  for (const k of Object.keys(appleSubs)) delete appleSubs[k];
  events = [];
  failChildAt = null;
  gate = null;
  storeConfigured = true;
  markerWriteFails = false;
  prefixDeleteFails = false;
  revokeResult = async () => "revoked";
  for (const m of [
    clerkAdmin.deleteUser,
    clerkAdmin.appleSubjects,
    appleRevoker.revokeCode,
    log,
    store.writeJson,
    store.deletePrefix,
  ]) {
    m.mockClear();
  }
});

/** The user with an Apple sign-in on `c1` and a second one, `c2`. */
function seedAppleUser() {
  seed({ id: "u1", clerkId: "c1", secondaryClerkId: "c2" });
  appleSubs.c1 = ["apple-A"];
}

describe("deleteAccount", () => {
  test("a full run: revoke, tombstone, Clerk (caller last, under one lock), marker, final deletes, sweep", async () => {
    seedAppleUser();
    const result = await service.deleteAccount("c1", { appleAuthorizationCode: "code-1" });
    expect(result).toEqual({ revocation: "revoked", completion: "done" });

    expect(appleRevoker.revokeCode).toHaveBeenCalledWith("code-1", ["apple-A"]);
    const order = [
      "apple:revoke",
      "tombstone",
      "clerk:c2",
      "clerk:c1",
      "marker:",
      "child0",
      "child8",
      "deleteUserRow",
      "sweep:uploads/u1/",
    ].map(indexOf);
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);

    // Tombstone under the identity locks, then the user lock, on one transaction.
    const tombstoneTx = events[indexOf("tombstone")]!.split("@")[1];
    expect(events).toContain(`open:clerk[c1,c2]@${tombstoneTx}`);
    expect(events).toContain(`join:user[u1]@${tombstoneTx}`);

    // Both Clerk deletes inside one user-lock transaction.
    const clerkTx = events.slice(0, indexOf("clerk:c2")).filter((e) => e.startsWith("open:")).at(-1);
    expect(clerkTx).toMatch(/^open:user\[u1\]@/);
    const clerkTxId = clerkTx!.split("@")[1];
    expect(events.indexOf(`close@${clerkTxId}`)).toBeGreaterThan(indexOf("clerk:c1"));

    // Every child delete, then the user row, in one transaction under the identity and user locks.
    const finalTx = events[indexOf("child0")]!.split("@")[1];
    for (let i = 0; i < 9; i++) expect(events).toContain(`child${i}@${finalTx}`);
    expect(events).toContain(`deleteUserRow@${finalTx}`);
    expect(events).toContain(`open:clerk[c1,c2]@${finalTx}`);
    expect(rows.has("u1")).toBe(false);
    expect(clerkUsers.size).toBe(0);

    const marker = objects.get("account-deletions/u1.json") as Record<string, unknown>;
    expect(marker).toEqual({
      userId: "u1",
      prefixes: ["uploads/u1/", "uploads/c1/", "uploads/c2/", "flock-deletions/u1/"],
      deletedAt: NOW.toISOString(),
      lastSweptAt: NOW.toISOString(),
    });
    expect(store.deletePrefix.mock.calls.map((c) => c[0])).toEqual([
      "uploads/u1/",
      "uploads/c1/",
      "uploads/c2/",
      "flock-deletions/u1/",
    ]);
  });

  test("the marker names each owned flock's summary images, written before the flocks are deleted, and the sweep removes them", async () => {
    seed({ id: "u1", clerkId: "c1" });
    ownedFlocks.set("u1", ["f1", "f2"]);
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "done" });
    const markers = events.filter((e) => e.startsWith("marker:")).map((e) => JSON.parse(e.slice(7)));
    expect(markers[0]?.prefixes).toEqual([
      "uploads/u1/",
      "uploads/c1/",
      "summary-images/f1",
      "summary-images/f2",
      "flock-deletions/u1/",
    ]);
    expect(indexOf("marker:")).toBeLessThan(indexOf("child8"));
    expect(store.deletePrefix.mock.calls.map((c) => c[0])).toEqual([
      "uploads/u1/",
      "uploads/c1/",
      "summary-images/f1",
      "summary-images/f2",
      "flock-deletions/u1/",
    ]);
  });

  test("a flock deleted earlier whose summary sweep failed: its recorded images are swept with the account, and the record too", async () => {
    // Export exists for f0, f0 was deleted, its post-delete sweep failed and left the record.
    seed({ id: "u1", clerkId: "c1" });
    ownedFlocks.set("u1", ["f1"]);
    objects.set("flock-deletions/u1/f0.json", { userId: "u1", flockId: "f0", prefixes: ["summary-images/f0"] });
    // A malformed record and another user's record name nothing for u1.
    objects.set("flock-deletions/u1/bad.json", { userId: "u1", prefixes: ["uploads/someone-else/"] });
    objects.set("flock-deletions/u2/f7.json", { userId: "u2", flockId: "f7", prefixes: ["summary-images/f7"] });
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "done" });
    const markers = events.filter((e) => e.startsWith("marker:")).map((e) => JSON.parse(e.slice(7)));
    expect(markers[0]?.prefixes).toEqual([
      "uploads/u1/",
      "uploads/c1/",
      "summary-images/f1",
      "summary-images/f0",
      "flock-deletions/u1/",
    ]);
    expect(indexOf("marker:")).toBeLessThan(indexOf("child0"));
    expect(store.deletePrefix.mock.calls.map((c) => c[0])).toContain("summary-images/f0");
    expect(store.deletePrefix.mock.calls.map((c) => c[0])).toContain("flock-deletions/u1/");
    expect(store.deletePrefix.mock.calls.map((c) => c[0])).not.toContain("summary-images/f7");
  });

  test("the flock lookup failing is a marker failure: no final transaction, the tombstone stays, scheduled", async () => {
    seed({ id: "u1", clerkId: "c1" });
    findOwnedFlockIds.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "scheduled" });
    expect(indexOf("child0")).toBe(-1);
    expect(rows.get("u1")?.deletionRequestedAt).toBeTruthy();
  });

  test("the marker is written before the final transaction, and deletedAt is set after it", async () => {
    seed({ id: "u1", clerkId: "c1" });
    await service.deleteAccount("c1", {});
    const markers = events.filter((e) => e.startsWith("marker:")).map((e) => JSON.parse(e.slice(7)));
    expect(markers[0]).toEqual({
      userId: "u1",
      prefixes: ["uploads/u1/", "uploads/c1/", "flock-deletions/u1/"],
      deletedAt: null,
      lastSweptAt: null,
    });
    const firstMarker = indexOf("marker:");
    expect(firstMarker).toBeLessThan(indexOf("child0"));
    const deletedAtWrite = events.findIndex((e) => e.startsWith("marker:") && e.includes('"deletedAt":"'));
    expect(deletedAtWrite).toBeGreaterThan(indexOf("deleteUserRow"));
  });

  for (const kind of ["exchange", "revoke", "identity"] as const) {
    test(`Apple ${kind} failing is BAD_GATEWAY and nothing is written`, async () => {
      seedAppleUser();
      revokeResult = async () => {
        throw new AppleRevokeError(kind, 400, "invalid_grant");
      };
      const error = await trpcError(service.deleteAccount("c1", { appleAuthorizationCode: "code-1" }));
      expect(error).toMatchObject({ code: "BAD_GATEWAY", message: APPLE_REVOKE_FAILED });
      expect(wrote()).toEqual([]);
      expect(rows.get("u1")?.deletionRequestedAt).toBeNull();
    });
  }

  test("a code for another Apple ID is BAD_REQUEST and nothing is written", async () => {
    seedAppleUser();
    revokeResult = async () => {
      throw new AppleRevokeError("mismatch");
    };
    const error = await trpcError(service.deleteAccount("c1", { appleAuthorizationCode: "code-1" }));
    expect(error).toMatchObject({ code: "BAD_REQUEST", message: APPLE_ID_MISMATCH });
    expect(wrote()).toEqual([]);
  });

  test("two Apple identities: every linked Apple subject is expected", async () => {
    seed({ id: "u1", clerkId: "c1", secondaryClerkId: "c2" });
    appleSubs.c1 = ["apple-A"];
    appleSubs.c2 = ["apple-B"];
    await service.deleteAccount("c2", { appleAuthorizationCode: "code-1" });
    expect(appleRevoker.revokeCode.mock.calls[0]?.[1]).toEqual(["apple-A", "apple-B"]);
  });

  test("two Apple identities, one code: only one is revoked, so the answer is manual-required", async () => {
    seed({ id: "u1", clerkId: "c1", secondaryClerkId: "c2" });
    appleSubs.c1 = ["apple-A"];
    appleSubs.c2 = ["apple-B"];
    expect(await service.deleteAccount("c1", { appleAuthorizationCode: "code-1" })).toEqual({
      revocation: "manual-required",
      completion: "done",
    });
    expect(appleRevoker.revokeCode).toHaveBeenCalledTimes(1);
    expect(rows.has("u1")).toBe(false);
  });

  test("one Apple identity on both Clerk ids (same subject): revoked", async () => {
    seed({ id: "u1", clerkId: "c1", secondaryClerkId: "c2" });
    appleSubs.c1 = ["apple-A"];
    appleSubs.c2 = ["apple-A"];
    expect((await service.deleteAccount("c1", { appleAuthorizationCode: "code-1" })).revocation).toBe("revoked");
  });

  test("Apple with no code is manual-required and the deletion completes", async () => {
    seedAppleUser();
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "manual-required", completion: "done" });
    expect(appleRevoker.revokeCode).not.toHaveBeenCalled();
    expect(rows.has("u1")).toBe(false);
  });

  test("no Apple key on the server is manual-required", async () => {
    seedAppleUser();
    revokeResult = async () => "unconfigured";
    expect(await service.deleteAccount("c1", { appleAuthorizationCode: "code-1" })).toEqual({
      revocation: "manual-required",
      completion: "done",
    });
  });

  test("no Apple sign-in is not-apple and Apple is never called", async () => {
    seed({ id: "u1", clerkId: "c1" });
    expect(await service.deleteAccount("c1", { appleAuthorizationCode: "code-1" })).toEqual({
      revocation: "not-apple",
      completion: "done",
    });
    expect(appleRevoker.revokeCode).not.toHaveBeenCalled();
  });

  test("Clerk failing at c2: INTERNAL_SERVER_ERROR and no final delete; resume as c2 finishes", async () => {
    seedAppleUser();
    clerkFails.add("c2");
    const error = await trpcError(service.deleteAccount("c1", {}));
    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: DELETE_ACCOUNT_FAILED });
    expect(indexOf("child0")).toBe(-1);
    expect(indexOf("marker:")).toBe(-1);
    expect(rows.get("u1")?.deletionRequestedAt).toBe(NOW.toISOString());
    expect(clerkUsers.has("c1")).toBe(true);

    clerkFails.clear();
    clerkUsers.delete("c1"); // c1 went away meanwhile: Clerk answers 404.
    clerkAdmin.deleteUser.mockClear();
    expect(await service.resumeAccountDeletion("c2")).toEqual({ revocation: null, completion: "done" });
    expect(clerkAdmin.deleteUser.mock.calls.map((c) => c[0])).toEqual(["c1", "c2"]);
    expect(await clerkAdmin.deleteUser.mock.results[0]!.value).toBe("missing");
    expect(await clerkAdmin.deleteUser.mock.results[1]!.value).toBe("deleted");
    expect(rows.has("u1")).toBe(false);
  });

  test("a Clerk timeout inside the lock is retryable: INTERNAL, the lock is let go, a retry finishes", async () => {
    seed({ id: "u1", clerkId: "c1" });
    clerkAdmin.deleteUser.mockImplementationOnce(async () => {
      throw new ClerkTimeoutError("deleteUser");
    });
    const error = await trpcError(service.deleteAccount("c1", {}));
    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: DELETE_ACCOUNT_FAILED });
    expect(events.at(-1)).toMatch(/^close@/);
    expect(rows.get("u1")?.deletionRequestedAt).toBe(NOW.toISOString());
    expect(await service.resumeAccountDeletion("c1")).toEqual({ revocation: null, completion: "done" });
    expect(rows.has("u1")).toBe(false);
  });

  test("Clerk failing at the caller after the other is deleted: a retry skips what's done", async () => {
    seed({ id: "u1", clerkId: "c1", secondaryClerkId: "c2" });
    clerkFails.add("c1");
    await trpcError(service.deleteAccount("c1", {}));
    expect(clerkUsers.has("c2")).toBe(false);
    clerkFails.clear();
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: null, completion: "done" });
    expect(rows.has("u1")).toBe(false);
    expect(clerkUsers.size).toBe(0);
  });

  test("an already tombstoned row with a code: no Apple call, revocation null, the finish runs", async () => {
    seedAppleUser();
    rows.get("u1")!.deletionRequestedAt = "2026-12-01T00:00:00.000Z";
    expect(await service.deleteAccount("c1", { appleAuthorizationCode: "code-1" })).toEqual({
      revocation: null,
      completion: "done",
    });
    expect(appleRevoker.revokeCode).not.toHaveBeenCalled();
    expect(indexOf("tombstone")).toBe(-1);
    expect(rows.has("u1")).toBe(false);
  });

  test("two concurrent calls serialize: each Clerk user is deleted once, the second final delete skips", async () => {
    seed({ id: "u1", clerkId: "c1", secondaryClerkId: "c2" });
    const hold = deferred();
    gate = hold.promise;
    const first = service.deleteAccount("c1", {});
    const second = service.deleteAccount("c2", {});
    await new Promise((r) => setTimeout(r, 5));
    hold.resolve();
    const results = await Promise.all([first, second]);
    expect(results.map((r) => r.completion)).toEqual(["done", "done"]);
    const outcomes = await Promise.all(clerkAdmin.deleteUser.mock.results.map((r) => r.value));
    const deletedIds = clerkAdmin.deleteUser.mock.calls.filter((_, i) => outcomes[i] === "deleted").map((c) => c[0]);
    expect(deletedIds.sort()).toEqual(["c1", "c2"]);
    expect(events.filter((e) => e.startsWith("deleteUserRow"))).toHaveLength(1);
    // The second final transaction found no row, so it ran no deletes at all.
    expect(events.filter((e) => e.startsWith("child0"))).toHaveLength(1);
    expect(rows.has("u1")).toBe(false);
  });

  test("the final transaction failing: completion scheduled, no throw, the tombstone stays", async () => {
    seed({ id: "u1", clerkId: "c1" });
    failChildAt = 4;
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "scheduled" });
    expect(rows.get("u1")?.deletionRequestedAt).toBe(NOW.toISOString());
    expect(log.mock.calls.some((c) => c[0] === "account_final_delete_failed")).toBe(true);
    expect(indexOf("sweep:")).toBe(-1);
  });

  test("the marker write failing: no final transaction, the tombstone stays, scheduled", async () => {
    seed({ id: "u1", clerkId: "c1" });
    markerWriteFails = true;
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "scheduled" });
    expect(indexOf("child0")).toBe(-1);
    expect(rows.get("u1")?.deletionRequestedAt).toBe(NOW.toISOString());
    expect(log.mock.calls.some((c) => c[0] === "account_final_delete_failed")).toBe(true);
  });

  test("no bucket configured: no final transaction, scheduled", async () => {
    seed({ id: "u1", clerkId: "c1" });
    storeConfigured = false;
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "scheduled" });
    expect(indexOf("child0")).toBe(-1);
    expect(rows.has("u1")).toBe(true);
  });

  test("an existing marker keeps its fields when rewritten", async () => {
    seed({ id: "u1", clerkId: "c1" });
    objects.set("account-deletions/u1.json", {
      userId: "u1",
      prefixes: ["uploads/u1/", "uploads/old/"],
      deletedAt: null,
      lastSweptAt: "2026-12-02T00:00:00.000Z",
    });
    await service.deleteAccount("c1", {});
    const first = JSON.parse(events.find((e) => e.startsWith("marker:"))!.slice(7));
    expect(first).toEqual({
      userId: "u1",
      prefixes: ["uploads/u1/", "uploads/old/", "uploads/c1/", "flock-deletions/u1/"],
      deletedAt: null,
      lastSweptAt: "2026-12-02T00:00:00.000Z",
    });
  });

  test("sweep failures still answer done, with photo_sweep_failed logged", async () => {
    seed({ id: "u1", clerkId: "c1" });
    prefixDeleteFails = true;
    expect(await service.deleteAccount("c1", {})).toEqual({ revocation: "not-apple", completion: "done" });
    expect(log.mock.calls.some((c) => c[0] === "photo_sweep_failed")).toBe(true);
    expect(rows.has("u1")).toBe(false);
  });

  test("no row: only the caller's Clerk user is deleted, inside the caller's identity lock", async () => {
    clerkUsers.add("c9");
    expect(await service.deleteAccount("c9", { appleAuthorizationCode: "code-1" })).toEqual({
      revocation: "not-apple",
      completion: "done",
    });
    const open = events.indexOf(events.find((e) => e.startsWith("open:clerk[c9]"))!);
    const tx = events[open]!.split("@")[1];
    const reread = events.indexOf(`find:c9@${tx}`);
    const del = events.indexOf("clerk:c9");
    const close = events.indexOf(`close@${tx}`);
    expect(open).toBeGreaterThanOrEqual(0);
    expect(open < reread && reread < del && del < close).toBe(true);
    expect(clerkAdmin.deleteUser.mock.calls.map((c) => c[0])).toEqual(["c9"]);
    expect(appleRevoker.revokeCode).not.toHaveBeenCalled();
  });

  test("no row, Apple and a code: revoked inside the identity lock, then the Clerk user is deleted", async () => {
    clerkUsers.add("c9");
    appleSubs.c9 = ["apple-Z"];
    expect(await service.deleteAccount("c9", { appleAuthorizationCode: "code-9" })).toEqual({
      revocation: "revoked",
      completion: "done",
    });
    expect(appleRevoker.revokeCode).toHaveBeenCalledWith("code-9", ["apple-Z"]);
    const tx = events.find((e) => e.startsWith("open:clerk[c9]"))!.split("@")[1];
    const [open, revoke, del, close] = [`open:clerk[c9]@${tx}`, "apple:revoke", "clerk:c9", `close@${tx}`].map((e) =>
      events.indexOf(e),
    ) as [number, number, number, number];
    expect(open < revoke && revoke < del && del < close).toBe(true);
    expect(clerkUsers.has("c9")).toBe(false);
  });

  test("no row, Apple and no code (or no server key): manual-required, the Clerk user is deleted", async () => {
    clerkUsers.add("c9");
    appleSubs.c9 = ["apple-Z"];
    expect(await service.deleteAccount("c9", {})).toEqual({ revocation: "manual-required", completion: "done" });
    expect(appleRevoker.revokeCode).not.toHaveBeenCalled();
    expect(clerkUsers.has("c9")).toBe(false);

    clerkUsers.add("c8");
    appleSubs.c8 = ["apple-Y"];
    revokeResult = async () => "unconfigured";
    expect(await service.deleteAccount("c8", { appleAuthorizationCode: "code-8" })).toEqual({
      revocation: "manual-required",
      completion: "done",
    });
  });

  test("no row, Apple failing or another Apple ID: the error, and the Clerk user is kept", async () => {
    clerkUsers.add("c9");
    appleSubs.c9 = ["apple-Z"];
    revokeResult = async () => {
      throw new AppleRevokeError("exchange", 400, "invalid_grant");
    };
    const gateway = await trpcError(service.deleteAccount("c9", { appleAuthorizationCode: "code-9" }));
    expect(gateway).toMatchObject({ code: "BAD_GATEWAY", message: APPLE_REVOKE_FAILED });
    revokeResult = async () => {
      throw new AppleRevokeError("mismatch");
    };
    const mismatch = await trpcError(service.deleteAccount("c9", { appleAuthorizationCode: "code-9" }));
    expect(mismatch).toMatchObject({ code: "BAD_REQUEST", message: APPLE_ID_MISMATCH });
    expect(clerkAdmin.deleteUser).not.toHaveBeenCalled();
    expect(clerkUsers.has("c9")).toBe(true);
  });

  test("no row and Clerk failing: DELETE_ACCOUNT_FAILED, logged", async () => {
    clerkUsers.add("c9");
    clerkFails.add("c9");
    const error = await trpcError(service.deleteAccount("c9", {}));
    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: DELETE_ACCOUNT_FAILED });
    expect(log.mock.calls.some((c) => c[0] === "account_delete_failed")).toBe(true);
  });

  test("no row at first, but one at the re-read: the normal phases run", async () => {
    let reads = 0;
    findUserForDeletion.mockImplementation(async (dbOrTx: unknown, clerkId: string) => {
      events.push(`find:${clerkId}@${txName(dbOrTx)}`);
      if (reads++ === 0) return undefined;
      // Provisioning committed meanwhile.
      if (!rows.has("u7")) seed({ id: "u7", clerkId: "c7" });
      return { ...rows.get("u7")! };
    });
    try {
      expect(await service.deleteAccount("c7", {})).toEqual({ revocation: "not-apple", completion: "done" });
    } finally {
      findUserForDeletion.mockImplementation(async (dbOrTx: unknown, clerkId: string) => {
        events.push(`find:${clerkId}@${txName(dbOrTx)}`);
        const row = byClerkId(clerkId);
        return row ? { ...row } : undefined;
      });
    }
    expect(indexOf("tombstone")).toBeGreaterThan(-1);
    expect(rows.has("u7")).toBe(false);
    expect(clerkUsers.has("c7")).toBe(false);
  });
});

/** Whether a log detail holds an object other than a plain record or array (an Error, a response...). */
function holdsObjects(value: unknown): boolean {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(holdsObjects);
  if (Object.getPrototypeOf(value) !== Object.prototype) return true;
  return Object.values(value).some(holdsObjects);
}

describe("logging", () => {
  test("every failure logs `name: message` strings, never the error objects", async () => {
    // account_delete_failed (the orphan path), with a cause that carries a payload.
    clerkUsers.add("c9");
    clerkAdmin.deleteUser.mockImplementationOnce(async () => {
      throw Object.assign(new Error("clerk c9 down"), { payload: { email: "a@b.co" } });
    });
    await trpcError(service.deleteAccount("c9", {}));

    // account_clerk_delete_failed.
    seed({ id: "u1", clerkId: "c1" });
    clerkFails.add("c1");
    await trpcError(service.deleteAccount("c1", {}));
    clerkFails.clear();

    // account_final_delete_failed (marker), then photo_sweep_failed.
    seed({ id: "u2", clerkId: "c2" });
    markerWriteFails = true;
    await service.deleteAccount("c2", {});
    markerWriteFails = false;
    seed({ id: "u3", clerkId: "c3" });
    prefixDeleteFails = true;
    await service.deleteAccount("c3", {});
    prefixDeleteFails = false;

    // apple_revoke_failed and account_apple_lookup_failed.
    seed({ id: "u4", clerkId: "c4" });
    appleSubs.c4 = ["apple-A"];
    revokeResult = async () => {
      throw new AppleRevokeError("exchange", 500);
    };
    await trpcError(service.deleteAccount("c4", { appleAuthorizationCode: "code" }));
    clerkAdmin.appleSubjects.mockImplementationOnce(async () => {
      throw new Error("clerk lookup down");
    });
    await trpcError(service.deleteAccount("c4", { appleAuthorizationCode: "code" }));

    const logged = log.mock.calls.map((c) => c[0]);
    for (const event of [
      "account_delete_failed",
      "account_clerk_delete_failed",
      "account_final_delete_failed",
      "photo_sweep_failed",
      "apple_revoke_failed",
      "account_apple_lookup_failed",
    ]) {
      expect(logged).toContain(event);
    }
    for (const [event, detail] of log.mock.calls) {
      expect({ event, objects: holdsObjects(detail) || detail instanceof Error }).toEqual({ event, objects: false });
    }
    expect(JSON.stringify(log.mock.calls)).not.toContain("a@b.co");
    expect(log.mock.calls.find((c) => c[0] === "account_clerk_delete_failed")?.[1]).toEqual({
      userId: "u1",
      error: "Error: clerk c1 down",
    });
  });
});

describe("resumeAccountDeletion", () => {
  test("an untombstoned row is PRECONDITION_FAILED and nothing is written", async () => {
    seed({ id: "u1", clerkId: "c1" });
    const error = await trpcError(service.resumeAccountDeletion("c1"));
    expect(error.code).toBe("PRECONDITION_FAILED");
    expect(wrote()).toEqual([]);
  });

  test("no row is PRECONDITION_FAILED and nothing is written", async () => {
    clerkUsers.add("c1");
    const error = await trpcError(service.resumeAccountDeletion("c1"));
    expect(error.code).toBe("PRECONDITION_FAILED");
    expect(wrote()).toEqual([]);
  });

  test("a tombstoned row finishes, with revocation null", async () => {
    seed({ id: "u1", clerkId: "c1", deletionRequestedAt: "2026-12-01T00:00:00.000Z" });
    expect(await service.resumeAccountDeletion("c1")).toEqual({ revocation: null, completion: "done" });
    expect(rows.has("u1")).toBe(false);
  });
});

describe("finishDeletion", () => {
  test("a crash right after the DB commit: the next run finds no row, sweeps from the marker, done", async () => {
    objects.set("account-deletions/u1.json", {
      userId: "u1",
      prefixes: ["uploads/u1/"],
      deletedAt: null,
      lastSweptAt: null,
    });
    expect(await service.finishDeletion("u1", "c1")).toBe("done");
    expect(store.deletePrefix.mock.calls.map((c) => c[0])).toEqual(["uploads/u1/"]);
    expect(objects.get("account-deletions/u1.json")).toMatchObject({
      deletedAt: NOW.toISOString(),
      lastSweptAt: NOW.toISOString(),
    });
    expect(clerkAdmin.deleteUser).not.toHaveBeenCalled();
  });

  test("an untombstoned row is refused before any Clerk call", async () => {
    seed({ id: "u1", clerkId: "c1" });
    await trpcError(service.finishDeletion("u1", "c1"));
    expect(clerkAdmin.deleteUser).not.toHaveBeenCalled();
  });
});
