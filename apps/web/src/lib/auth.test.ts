import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";

type Row = {
  id: string;
  email: string | null;
  clerkId: string | null;
  secondaryClerkId: string | null;
  name: string | null;
  image: string | null;
  deletionRequestedAt: string | null;
};

let clerkUser: Record<string, unknown> | null = null;
// The user table, in memory. The real provisionDecision and linkClerkIdentity run against it.
let rows: Row[] = [];
// Every write, with the handle it ran on.
const writes: Array<{ kind: "update" | "insert"; values: Record<string, unknown>; on: unknown }> = [];
// What ran inside the Clerk identity lock, and on which handle.
const lockLog: Array<{ what: string; on: unknown }> = [];
let clerkLocks: string[][] = [];

mock.module("@clerk/nextjs/server", () => ({ currentUser: async () => clerkUser }));
mock.module("next/navigation", () => ({
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));

const holds = (r: Row, clerkId: string) => r.clerkId === clerkId || r.secondaryClerkId === clerkId;
const currentClerkId = () => (clerkUser?.id as string) ?? "";

function chain(result: () => unknown) {
  const c: Record<string, unknown> = {};
  for (const k of ["from", "where", "limit", "returning", "onConflictDoNothing"]) c[k] = () => c;
  c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
    Promise.resolve(result()).then(res, rej);
  return c;
}

// The unlocked fast path reads the row by Clerk id on the root db.
const db = {
  name: "root",
  select: () => chain(() => rows.filter((r) => holds(r, currentClerkId()))),
};
mock.module("./db", () => ({ db }));
mock.module("@lib/db", () => ({ db }));

// The Clerk identity lock's transaction: provisioning inserts on it.
const fakeTx = {
  name: "clerk-tx",
  select: () => chain(() => rows.filter((r) => holds(r, currentClerkId()))),
  insert: () => ({
    values: (values: Record<string, unknown>) => {
      writes.push({ kind: "insert", values, on: fakeTx });
      lockLog.push({ what: "insert", on: fakeTx });
      const created = { secondaryClerkId: null, deletionRequestedAt: null, ...values } as Row;
      rows.push(created);
      return chain(() => [created]);
    },
  }),
};

mock.module("../data/user-lock", () => ({
  withClerkIdentityLock: async (_dbOrTx: unknown, clerkIds: string[], fn: (tx: unknown) => Promise<unknown>) => {
    clerkLocks.push(clerkIds);
    return fn(fakeTx);
  },
  withUserWriteLock: async (dbOrTx: unknown, userId: string, fn: (tx: unknown) => Promise<unknown>) => {
    const r = rows.find((x) => x.id === userId);
    if (!r || r.deletionRequestedAt) {
      throw new TRPCError({ code: "FORBIDDEN", message: ACCOUNT_DELETION_PENDING });
    }
    return fn(dbOrTx);
  },
}));
mock.module("../data/account.repository", () => ({
  findUserForDeletion: async (tx: unknown, clerkId: string) => {
    lockLog.push({ what: "decision", on: tx });
    return rows.find((r) => holds(r, clerkId));
  },
  findUserByEmail: async (tx: unknown, email: string) => {
    lockLog.push({ what: "decision", on: tx });
    return rows.find((r) => r.email === email);
  },
  findUserById: async (_tx: unknown, id: string) => rows.find((r) => r.id === id),
  setClerkSlot: async (
    tx: unknown,
    id: string,
    slot: "clerkId" | "secondaryClerkId",
    clerkId: string,
    values: Record<string, unknown>,
  ) => {
    const r = rows.find((x) => x.id === id)!;
    const next = { [slot]: clerkId, ...values };
    writes.push({ kind: "update", values: next, on: tx });
    Object.assign(r, next);
    return r;
  },
}));
// Which Clerk ids Clerk no longer has (deleted accounts).
let deletedInClerk = new Set<string>();
mock.module("@lib/clerk-admin", () => ({ clerkAdmin: { exists: async (id: string) => !deletedInClerk.has(id) } }));

const { currentUsr } = await import("./auth");
const { requireUserId } = await import("../actions/require-user");

const signIn = (status: string, id = "clerk_new") => ({
  id,
  fullName: "New",
  imageUrl: "",
  primaryEmailAddressId: "e1",
  primaryEmailAddress: { emailAddress: "owner@example.com" },
  emailAddresses: [{ id: "e1", emailAddress: "owner@example.com", verification: { status } }],
});

const row = (over: Partial<Row> = {}): Row => ({
  id: "u_existing",
  email: "owner@example.com",
  clerkId: "clerk_owner",
  secondaryClerkId: null,
  name: "Owner",
  image: null,
  deletionRequestedAt: null,
  ...over,
});
const TOMB = "2026-12-03 10:00:00.000";

beforeEach(() => {
  clerkUser = null;
  rows = [];
  writes.length = 0;
  lockLog.length = 0;
  clerkLocks = [];
  deletedInClerk = new Set();
});

describe("currentUsr fast path", () => {
  test("a row found by Clerk id is returned as is, without the lock", async () => {
    clerkUser = signIn("verified", "clerk_owner");
    rows = [row()];
    const usr = await currentUsr();
    expect(usr.id).toBe("u_existing");
    expect(clerkLocks).toEqual([]);
    expect(writes).toEqual([]);
  });

  test("a tombstoned row is returned with its deletion time, and requireUserId refuses it", async () => {
    clerkUser = signIn("verified", "clerk_owner");
    rows = [row({ deletionRequestedAt: TOMB })];
    const usr = await currentUsr();
    expect(usr.deletionRequestedAt).toBe(TOMB);
    expect(clerkLocks).toEqual([]);
    await expect(requireUserId()).rejects.toThrow(ACCOUNT_DELETION_PENDING);
  });
});

describe("currentUsr provisioning (under the Clerk identity lock)", () => {
  test("a verified email matching a tombstoned row is refused: no write, the Clerk-only fallback", async () => {
    clerkUser = signIn("verified");
    rows = [row({ clerkId: null, deletionRequestedAt: TOMB })];
    const usr = await currentUsr();
    expect(clerkLocks).toEqual([["clerk_new"]]);
    expect(writes).toEqual([]);
    expect(usr.id).toBe("clerk_new");
    expect("clerkId" in usr).toBe(false);
  });

  test("an unverified primary email never links to the existing user", async () => {
    clerkUser = signIn("unverified");
    rows = [row({ clerkId: null })];
    const usr = await currentUsr();
    expect(writes).toEqual([]);
    expect("clerkId" in usr).toBe(false);
  });

  test("regression: a verified email matching a live row with no Clerk id fills clerkId (no insert)", async () => {
    clerkUser = signIn("verified");
    rows = [row({ clerkId: null })];
    const usr = await currentUsr();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ kind: "update", values: { clerkId: "clerk_new" }, on: fakeTx });
    expect(usr.id).toBe("u_existing");
    expect(usr.clerkId).toBe("clerk_new");
  });

  test("regression: with clerkId taken and secondaryClerkId free, it links as secondary (no insert)", async () => {
    clerkUser = signIn("verified");
    rows = [row()];
    const usr = await currentUsr();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ kind: "update", values: { secondaryClerkId: "clerk_new" }, on: fakeTx });
    expect(usr.id).toBe("u_existing");
    expect(usr.clerkId).toBe("clerk_owner");
  });

  test("a new user is inserted; the decision and the insert both run on the lock's transaction", async () => {
    clerkUser = signIn("verified");
    const usr = await currentUsr();
    expect(clerkLocks).toEqual([["clerk_new"]]);
    expect(writes.map((w) => w.kind)).toEqual(["insert"]);
    expect(writes[0]?.values).toMatchObject({ clerkId: "clerk_new", email: "owner@example.com" });
    expect(lockLog.length).toBeGreaterThan(1);
    expect(lockLog.every((e) => e.on === fakeTx)).toBe(true);
    expect(lockLog.map((e) => e.what)).toContain("decision");
    expect(lockLog.at(-1)?.what).toBe("insert");
    expect(usr.clerkId).toBe("clerk_new");
  });
  test("a deleted Clerk identity whose email now belongs to a replacement account is refused; that row is untouched", async () => {
    clerkUser = signIn("verified", "clerk_deleted");
    deletedInClerk.add("clerk_deleted");
    const replacement = row({ id: "u_replacement", clerkId: "clerk_owner", secondaryClerkId: null });
    rows = [replacement];
    const before = { ...replacement };
    const usr = await currentUsr();
    expect(writes).toEqual([]);
    expect(rows).toEqual([before]);
    expect(usr.id).toBe("clerk_deleted");
    expect("clerkId" in usr).toBe(false);
  });
});
