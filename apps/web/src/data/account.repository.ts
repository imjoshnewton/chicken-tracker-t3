import { and, asc, eq, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import {
  account,
  breed,
  eggLog,
  expense,
  flock,
  notification,
  session,
  task,
  user,
} from "@lib/db/schema-postgres";
import type { DBOrTx } from "@lib/db/types";
import { lockedUserColumns, type LockedUser } from "./user-lock";

export type UserRow = typeof user.$inferSelect;

// --- Query builders (no I/O; tests render them with `toSQL()`) ---

export const markDeletionRequestedQuery = (dbOrTx: DBOrTx, userId: string, nowIso: string) =>
  dbOrTx
    .update(user)
    // The first request time wins: a retried request never moves the tombstone forward.
    .set({ deletionRequestedAt: sql`coalesce(${user.deletionRequestedAt}, ${nowIso}::timestamp(3))` })
    .where(eq(user.id, userId))
    .returning(lockedUserColumns);

export const findUserForDeletionQuery = (dbOrTx: DBOrTx, clerkId: string) =>
  dbOrTx
    .select()
    .from(user)
    .where(or(eq(user.clerkId, clerkId), eq(user.secondaryClerkId, clerkId)))
    .limit(1);

export const findUserByEmailQuery = (dbOrTx: DBOrTx, email: string) =>
  dbOrTx.select().from(user).where(eq(user.email, email)).limit(1);

export const findUserByIdQuery = (dbOrTx: DBOrTx, userId: string) =>
  dbOrTx.select().from(user).where(eq(user.id, userId)).limit(1);

export const findTombstoneByEmailQuery = (dbOrTx: DBOrTx, email: string) =>
  dbOrTx
    .select()
    .from(user)
    .where(and(eq(user.email, email), isNotNull(user.deletionRequestedAt)))
    .limit(1);

export const findStaleTombstonesQuery = (dbOrTx: DBOrTx, olderThanIso: string, limit: number) =>
  dbOrTx
    .select({ id: user.id })
    .from(user)
    .where(lt(user.deletionRequestedAt, olderThanIso))
    .orderBy(asc(user.deletionRequestedAt))
    .limit(limit);

export const deleteTombstonedUserQuery = (dbOrTx: DBOrTx, userId: string) =>
  dbOrTx
    .delete(user)
    .where(and(eq(user.id, userId), isNotNull(user.deletionRequestedAt)))
    .returning({ id: user.id });

// --- Reads and writes ---

/** Tombstones the user (keeping the first request time). Null when the row is gone. */
export async function markDeletionRequested(
  dbOrTx: DBOrTx,
  userId: string,
  nowIso: string,
): Promise<LockedUser | null> {
  const [row] = await markDeletionRequestedQuery(dbOrTx, userId, nowIso);
  return row ?? null;
}

/** The row holding `clerkId` in either Clerk id column, tombstoned or not. */
export async function findUserForDeletion(dbOrTx: DBOrTx, clerkId: string): Promise<UserRow | undefined> {
  const [row] = await findUserForDeletionQuery(dbOrTx, clerkId);
  return row;
}

/** The row with this email, tombstoned or not. */
export async function findUserByEmail(dbOrTx: DBOrTx, email: string): Promise<UserRow | undefined> {
  const [row] = await findUserByEmailQuery(dbOrTx, email);
  return row;
}

export async function findUserById(dbOrTx: DBOrTx, userId: string): Promise<UserRow | undefined> {
  const [row] = await findUserByIdQuery(dbOrTx, userId);
  return row;
}

/** A tombstoned row with this email, if any. */
export async function findTombstoneByEmail(dbOrTx: DBOrTx, email: string): Promise<UserRow | undefined> {
  const [row] = await findTombstoneByEmailQuery(dbOrTx, email);
  return row;
}

/** Ids of users tombstoned before `olderThanIso`, oldest first. */
export async function findStaleTombstones(dbOrTx: DBOrTx, olderThanIso: string, limit: number): Promise<string[]> {
  const rows = await findStaleTombstonesQuery(dbOrTx, olderThanIso, limit);
  return rows.map((r) => r.id);
}

/**
 * Puts `clerkId` into one identity slot and refreshes the profile fields, as sign-in linking always has.
 * Called only under the user's write lock (see `linkClerkIdentity`).
 */
export async function setClerkSlot(
  dbOrTx: DBOrTx,
  userId: string,
  slot: "clerkId" | "secondaryClerkId",
  clerkId: string,
  values: { email: string | null; image: string | null; name: string | null },
): Promise<UserRow | undefined> {
  const [row] = await dbOrTx
    .update(user)
    .set({ [slot]: clerkId, email: values.email, image: values.image, name: values.name })
    .where(eq(user.id, userId))
    .returning();
  return row;
}

/** Ids of every flock the user owns (deleted or not). */
export async function findOwnedFlockIds(dbOrTx: DBOrTx, userId: string): Promise<string[]> {
  const rows = await dbOrTx.select({ id: flock.id }).from(flock).where(eq(flock.userId, userId));
  return rows.map((r) => r.id);
}

/**
 * The deletes that remove everything a user owns, in order: rows of the user's flocks (deleted or not),
 * then rows keyed on the user, then the flocks themselves. Flocks are deleted only here.
 */
export function userChildDeletes(dbOrTx: DBOrTx, userId: string) {
  const ownedFlocks = () => dbOrTx.select({ id: flock.id }).from(flock).where(eq(flock.userId, userId));
  return [
    dbOrTx.delete(eggLog).where(inArray(eggLog.flockId, ownedFlocks())),
    dbOrTx.delete(expense).where(inArray(expense.flockId, ownedFlocks())),
    dbOrTx.delete(breed).where(inArray(breed.flockId, ownedFlocks())),
    dbOrTx.delete(task).where(inArray(task.flockId, ownedFlocks())),
    dbOrTx.delete(task).where(eq(task.userId, userId)),
    dbOrTx.delete(notification).where(eq(notification.userId, userId)),
    dbOrTx.delete(session).where(eq(session.userId, userId)),
    dbOrTx.delete(account).where(eq(account.userId, userId)),
    dbOrTx.delete(flock).where(eq(flock.userId, userId)),
  ] as const;
}

/** Removes the user row, but only once it is tombstoned. Returns the id, or null when nothing was deleted. */
export async function deleteTombstonedUser(tx: DBOrTx, userId: string): Promise<string | null> {
  const [row] = await deleteTombstonedUserQuery(tx, userId);
  return row?.id ?? null;
}
