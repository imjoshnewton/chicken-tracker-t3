import { beforeEach, describe, expect, mock, test } from "bun:test";
import { NextRequest } from "next/server";

mock.module("@lib/qstash-verify", () => ({ verifyQStashRequest: async () => null }));

type Flock = { id: string; userId: string; deleted: boolean };
// The flocks as the cron run first sees them, and as each user's lock re-reads them.
let listed: Flock[] = [];
let current: Flock[] = [];
let lockedUser: string | null = null;
const reads: Array<{ on: string; user: string | null }> = [];
const inserts: Array<{ on: string; user: string | null; values: Array<Record<string, unknown>> }> = [];

function chain(result: () => unknown) {
  const c: Record<string, unknown> = {};
  for (const k of ["from", "where", "limit"]) c[k] = () => c;
  c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
    Promise.resolve(result()).then(res, rej);
  return c;
}

const db = {
  select: () => {
    reads.push({ on: "root", user: null });
    return chain(() => listed.filter((f) => !f.deleted).map((f) => ({ id: f.id, userId: f.userId })));
  },
  insert: () => {
    throw new Error("inserts must run inside a user's lock");
  },
};
const tx = {
  select: () => {
    reads.push({ on: "tx", user: lockedUser });
    return chain(() => current.filter((f) => f.userId === lockedUser && !f.deleted).map((f) => ({ id: f.id })));
  },
  insert: () => ({
    values: async (values: Array<Record<string, unknown>>) => {
      inserts.push({ on: "tx", user: lockedUser, values });
    },
  }),
};
mock.module("@lib/db", () => ({ db }));

let tombstoned = new Set<string>();
let failing = new Set<string>();
const lockCalls: Array<{ userId: string; opts: unknown }> = [];
mock.module("../../../data/user-lock", () => ({
  withUserWriteLock: async (
    _db: unknown,
    userId: string,
    fn: (t: unknown) => Promise<unknown>,
    opts?: { ifTombstoned?: string },
  ) => {
    lockCalls.push({ userId, opts });
    if (failing.has(userId)) throw new Error("connection reset");
    if (tombstoned.has(userId)) return { skipped: true };
    lockedUser = userId;
    try {
      return await fn(tx);
    } finally {
      lockedUser = null;
    }
  },
}));

const route = await import("./route");
const { POST } = route;
const run = () => POST(new NextRequest("http://x/api/createSummaryNotifications", { method: "POST" }));

beforeEach(() => {
  listed = [
    { id: "f1", userId: "u_live", deleted: false },
    { id: "f2", userId: "u_live", deleted: false },
    { id: "f3", userId: "u_dead", deleted: false },
  ];
  current = listed;
  tombstoned = new Set();
  failing = new Set();
  reads.length = 0;
  inserts.length = 0;
  lockCalls.length = 0;
});

describe("POST /api/createSummaryNotifications", () => {
  test("one tombstoned user: notifications only for the live user's flocks, read inside its lock", async () => {
    tombstoned.add("u_dead");
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ inserted: 2, failed: 0 });
    expect(lockCalls).toEqual([
      { userId: "u_live", opts: { ifTombstoned: "skip" } },
      { userId: "u_dead", opts: { ifTombstoned: "skip" } },
    ]);
    expect(reads).toContainEqual({ on: "tx", user: "u_live" });
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.user).toBe("u_live");
    expect(inserts[0]?.values.map((v) => v.userId)).toEqual(["u_live", "u_live"]);
    expect(inserts[0]?.values.map((v) => String(v.link).split("/")[3])).toEqual(["f1", "f2"]);
  });

  test("each user is locked once, however many flocks they have", async () => {
    await run();
    expect(lockCalls.map((c) => c.userId)).toEqual(["u_live", "u_dead"]);
  });

  test("the flocks are re-read under the lock: one deleted since the listing gets nothing", async () => {
    current = [{ ...listed[0]!, deleted: true }, listed[1]!, listed[2]!];
    const res = await run();
    expect(await res.json()).toEqual({ inserted: 2, failed: 0 });
    expect(inserts.flatMap((i) => i.values.map((v) => String(v.link).split("/")[3]))).toEqual(["f2", "f3"]);
  });

  test("one user's failure is counted and logged, the others still get theirs, and the run answers 200", async () => {
    // 200, not 5xx: a QStash retry would re-run every user and duplicate the notifications already inserted.
    failing.add("u_live");
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ inserted: 1, failed: 1 });
    expect(inserts.map((i) => i.user)).toEqual(["u_dead"]);
  });

  test("the function may run for 60 s (one transaction per user)", () => {
    expect(route.maxDuration).toBe(60);
  });
});
