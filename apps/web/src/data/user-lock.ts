import { TRPCError } from "@trpc/server";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";
import { eq, sql } from "drizzle-orm";
import { db } from "@lib/db";
import { runTransaction } from "@lib/db/utils";
import { user } from "@lib/db/schema-postgres";
import { isTombstoned } from "@lib/db-user";
import type { DBOrTx } from "@lib/db/types";

/** The columns a lock holder needs to decide whether the user may still write. */
export type LockedUser = {
  id: string;
  clerkId: string | null;
  secondaryClerkId: string | null;
  deletionRequestedAt: string | null;
};

export const lockedUserColumns = {
  id: user.id,
  clerkId: user.clerkId,
  secondaryClerkId: user.secondaryClerkId,
  deletionRequestedAt: user.deletionRequestedAt,
};

const userKey = (userId: string) => `flocknerd:user:${userId}`;
const clerkKey = (clerkId: string) => `flocknerd:clerk:${clerkId}`;

const advisoryLockSql = (key: string) => sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;

/** The transaction-scoped advisory lock for one user. Released when the transaction ends. */
export const userLockSql = (userId: string) => advisoryLockSql(userKey(userId));

/** The lock keys each open transaction already holds, so a nested call on the same transaction doesn't lock twice. */
const heldLocks = new WeakMap<object, Set<string>>();

function held(tx: DBOrTx): Set<string> {
  let keys = heldLocks.get(tx);
  if (!keys) {
    keys = new Set();
    heldLocks.set(tx, keys);
  }
  return keys;
}

async function lock(tx: DBOrTx, key: string): Promise<void> {
  const keys = held(tx);
  if (keys.has(key)) return;
  await tx.execute(advisoryLockSql(key));
  keys.add(key);
}

/** Runs `fn` in a transaction: a new one on the root `db`, else the one given. Never nests. */
function inTransaction<T>(dbOrTx: DBOrTx, fn: (tx: DBOrTx) => Promise<T>): Promise<T> {
  return dbOrTx === db ? runTransaction(fn) : fn(dbOrTx);
}

async function readLockedUser(tx: DBOrTx, userId: string): Promise<LockedUser | null> {
  const [row] = await tx.select(lockedUserColumns).from(user).where(eq(user.id, userId)).limit(1);
  return row ?? null;
}

/**
 * Takes the user's lock on the transaction (joining `dbOrTx` when it is one, opening one on the root `db`),
 * reads the user, and runs `fn` with the row, tombstoned or not, or null when it is gone. A transaction that
 * already holds this user's lock only re-reads the row. Used directly only by the deletion phases.
 */
export function withUserLock<T>(
  dbOrTx: DBOrTx,
  userId: string,
  fn: (tx: DBOrTx, row: LockedUser | null) => Promise<T>,
): Promise<T> {
  return inTransaction(dbOrTx, async (tx) => {
    await lock(tx, userKey(userId));
    return fn(tx, await readLockedUser(tx, userId));
  });
}

/**
 * Locks every Clerk identity in `clerkIds` (sorted, de-duplicated, skipping those this transaction already
 * holds), then runs `fn`. Same transaction rules as `withUserLock`. Callers that need both take this first.
 */
export function withClerkIdentityLock<T>(
  dbOrTx: DBOrTx,
  clerkIds: string[],
  fn: (tx: DBOrTx) => Promise<T>,
): Promise<T> {
  const keys = [...new Set(clerkIds)].sort().map(clerkKey);
  return inTransaction(dbOrTx, async (tx) => {
    for (const key of keys) await lock(tx, key);
    return fn(tx);
  });
}

export type IfTombstoned = "forbid" | "skip";

/**
 * Every write that creates or links a user's rows runs inside this. Under the user's lock, a missing or
 * tombstoned user is refused: FORBIDDEN (`ifTombstoned: "forbid"`, the default) or `{ skipped: true }`
 * without running `fn` (`"skip"`).
 */
export function withUserWriteLock<T>(
  dbOrTx: DBOrTx,
  userId: string,
  fn: (tx: DBOrTx) => Promise<T>,
  opts?: { ifTombstoned?: "forbid" },
): Promise<T>;
export function withUserWriteLock<T>(
  dbOrTx: DBOrTx,
  userId: string,
  fn: (tx: DBOrTx) => Promise<T>,
  opts: { ifTombstoned: IfTombstoned },
): Promise<T | { skipped: true }>;
export function withUserWriteLock<T>(
  dbOrTx: DBOrTx,
  userId: string,
  fn: (tx: DBOrTx) => Promise<T>,
  opts: { ifTombstoned?: IfTombstoned } = {},
): Promise<T | { skipped: true }> {
  return withUserLock<T | { skipped: true }>(dbOrTx, userId, async (tx, row) => {
    if (!row || isTombstoned(row)) {
      if (opts.ifTombstoned === "skip") return { skipped: true };
      throw new TRPCError({ code: "FORBIDDEN", message: ACCOUNT_DELETION_PENDING });
    }
    return fn(tx);
  });
}
