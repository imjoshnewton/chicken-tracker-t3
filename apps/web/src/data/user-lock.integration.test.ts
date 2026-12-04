/**
 * The per-user and Clerk-identity advisory locks against a real database, over two pool connections.
 * Runs ONLY on a disposable Neon branch: the whole file is skipped unless `E2E_NEON_BRANCH_ID` is set, and
 * before anything is imported or written, `beforeAll` requires the e2e harness's `assertBranchTarget()` plus a
 * local endpoint check. Run it only through the harness:
 *   E2E_HARNESS="$TMPDIR/fn-e2e" bash "$TMPDIR/fn-e2e/with-branch.sh" \
 *     bun test src/data/user-lock.integration.test.ts
 * It seeds its own users and notifications tagged with a run id and removes them afterwards.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

type Lock = typeof import("./user-lock");
type DbModule = typeof import("@lib/db");
type Schema = typeof import("@lib/db/schema-postgres");
type Orm = typeof import("drizzle-orm");
type Utils = typeof import("@lib/db/utils");

const runId = `t3-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

let lock: Lock;
let db: DbModule["db"];
let schema: Schema;
let orm: Orm;
let utils: Utils;
let ready = false;
const seededUsers: string[] = [];

/** Endpoint id of a Neon host (`ep-xxx-123456` or `ep-xxx-123456-pooler`). */
function endpointOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    return host.split(".")[0]!.replace(/-pooler$/, "");
  } catch {
    return null;
  }
}

async function guardBranchTarget(): Promise<void> {
  const harness = Bun.env.E2E_HARNESS;
  const endpointId = Bun.env.E2E_NEON_ENDPOINT_ID;
  if (!harness) throw new Error("E2E_HARNESS is not set: refusing to touch any database");
  if (!endpointId) throw new Error("E2E_NEON_ENDPOINT_ID is not set: refusing to touch any database");

  for (const name of ["DATABASE_URL", "DB_URL", "POSTGRES_URL"] as const) {
    const value = Bun.env[name];
    if (value === undefined) continue;
    if (endpointOf(value) !== endpointId) {
      throw new Error(`${name} does not point at the E2E branch endpoint: aborting`);
    }
  }
  if (!Bun.env.DATABASE_URL && !Bun.env.POSTGRES_URL) {
    throw new Error("No database URL set: aborting");
  }

  const { assertBranchTarget } = (await import(`${harness}/branch-target.ts`)) as {
    assertBranchTarget: () => Promise<void> | void;
  };
  await assertBranchTarget();
}

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Rejects when `promise` hasn't settled within `ms`. */
function within<T>(promise: Promise<T>, ms = 2000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`still waiting after ${ms} ms`)), ms)),
  ]);
}

async function seedUser(tag: string): Promise<string> {
  const id = `e2e-user-${runId}-${tag}`;
  await db.insert(schema.user).values({ id, name: `e2e ${runId}` });
  seededUsers.push(id);
  return id;
}

const tombstoneNow = "2026-12-03 10:00:00.000";

function insertNotification(tx: Parameters<Parameters<Lock["withUserWriteLock"]>[2]>[0], userId: string, tag: string) {
  return tx.insert(schema.notification).values({
    id: `e2e-n-${runId}-${tag}`,
    title: runId,
    message: tag,
    link: "/",
    userId,
  });
}

async function notificationsOf(userId: string) {
  return db.select().from(schema.notification).where(orm.eq(schema.notification.userId, userId));
}

describe.skipIf(!Bun.env.E2E_NEON_BRANCH_ID)("user locks on the E2E branch", () => {
  beforeAll(async () => {
    await guardBranchTarget();

    orm = await import("drizzle-orm");
    schema = await import("@lib/db/schema-postgres");
    ({ db } = await import("@lib/db"));
    utils = await import("@lib/db/utils");
    lock = await import("./user-lock");
    ready = true;
  });

  afterAll(async () => {
    if (!ready) return;
    for (const id of seededUsers) {
      await db.delete(schema.notification).where(orm.eq(schema.notification.userId, id));
      await db.delete(schema.user).where(orm.eq(schema.user.id, id));
    }
  });

  test("a write waits for the holder; a tombstone committed meanwhile refuses it, other users never wait", async () => {
    expect(ready).toBe(true);
    const u1 = await seedUser("a1");
    const u2 = await seedUser("a2");
    const holding = deferred();
    const release = deferred();

    const a = utils.runTransaction((tx) =>
      lock.withUserLock(tx, u1, async (ltx) => {
        holding.resolve();
        await release.promise;
        await ltx.update(schema.user).set({ deletionRequestedAt: tombstoneNow }).where(orm.eq(schema.user.id, u1));
      }),
    );
    await holding.promise;

    let ran = false;
    const b = lock.withUserWriteLock(db, u1, async (tx) => {
      ran = true;
      await insertNotification(tx, u1, "b");
    });
    const bSettled = b.then(
      () => null,
      (e: unknown) => e,
    );

    await sleep(200);
    expect(ran).toBe(false);
    expect(await within(lock.withUserWriteLock(db, u2, async () => "free"))).toBe("free");

    release.resolve();
    await a;
    expect(await within(bSettled)).toMatchObject({ code: "FORBIDDEN" });
    expect(ran).toBe(false);
    expect(await notificationsOf(u1)).toHaveLength(0);
  });

  test("a write that started first commits; the tombstone lands after it and the row is there to clean up", async () => {
    expect(ready).toBe(true);
    const u = await seedUser("b1");
    const inside = deferred();
    const release = deferred();

    const b = lock.withUserWriteLock(db, u, async (tx) => {
      await insertNotification(tx, u, "first");
      inside.resolve();
      await release.promise;
    });
    await inside.promise;

    let tombstoned = false;
    const a = utils.runTransaction((tx) =>
      lock.withUserLock(tx, u, async (ltx) => {
        await ltx.update(schema.user).set({ deletionRequestedAt: tombstoneNow }).where(orm.eq(schema.user.id, u));
        tombstoned = true;
      }),
    );
    await sleep(200);
    expect(tombstoned).toBe(false);

    release.resolve();
    await within(b);
    await within(a);
    expect(await notificationsOf(u)).toHaveLength(1);
    const [row] = await db.select().from(schema.user).where(orm.eq(schema.user.id, u));
    expect(row?.deletionRequestedAt).not.toBeNull();
  });

  test("reentrant on one transaction: no self-deadlock, and the inner call sees the outer insert", async () => {
    expect(ready).toBe(true);
    const u = await seedUser("c1");
    const txids: string[] = [];
    const txid = async (tx: Parameters<Parameters<Lock["withUserWriteLock"]>[2]>[0]) => {
      const result = (await tx.execute(orm.sql`select txid_current()::text as id`)) as unknown as {
        rows: Array<{ id: string }>;
      };
      return result.rows[0]!.id;
    };

    const seen = await within(
      lock.withUserWriteLock(db, u, async (outer) => {
        txids.push(await txid(outer));
        await insertNotification(outer, u, "outer");
        return lock.withUserWriteLock(outer, u, async (inner) => {
          txids.push(await txid(inner));
          return inner.select().from(schema.notification).where(orm.eq(schema.notification.userId, u));
        });
      }),
    );
    expect(seen).toHaveLength(1);
    expect(txids).toHaveLength(2);
    expect(txids[0]).toBe(txids[1]!);
  });

  test("Clerk identity locks are taken in sorted order: crossed lists don't deadlock", async () => {
    expect(ready).toBe(true);
    const c1 = `e2e-clerk-${runId}-1`;
    const c2 = `e2e-clerk-${runId}-2`;
    const hold = () => sleep(150);
    const both = Promise.all([
      lock.withClerkIdentityLock(db, [c2, c1], async () => {
        await hold();
        return "x";
      }),
      lock.withClerkIdentityLock(db, [c1, c2], async () => {
        await hold();
        return "y";
      }),
    ]);
    expect(await within(both)).toEqual(["x", "y"]);
  });
});
