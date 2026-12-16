import { flock, breed, eggLog, expense, task, user } from "@lib/db/schema-postgres";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DBOrTx } from "@lib/db/types";

/**
 * Get a flock by ID with its active (non-deleted) breeds, ordered by breed ID.
 */
export async function getFlockById(dbOrTx: DBOrTx, flockId: string) {
  return dbOrTx.query.flock.findFirst({
    where: eq(flock.id, flockId),
    with: {
      breeds: {
        where: eq(breed.deleted, false),
        orderBy: (breeds, { asc }) => [asc(breeds.id)],
      },
    },
  });
}

/**
 * Get all tasks for a given flock.
 */
export async function getFlockTasks(dbOrTx: DBOrTx, flockId: string) {
  return dbOrTx.select().from(task).where(eq(task.flockId, flockId));
}

/**
 * Get all flocks belonging to a user, returning a subset of flock fields.
 */
export async function getFlocksByUserId(dbOrTx: DBOrTx, userId: string) {
  return dbOrTx
    .select({
      id: flock.id,
      name: flock.name,
      description: flock.description,
      imageUrl: flock.imageUrl,
      type: flock.type,
      userId: flock.userId,
    })
    .from(user)
    .where(eq(user.id, userId))
    .innerJoin(flock, eq(flock.userId, user.id));
}

/**
 * Every flock a user owns, deleted or not, as id, name and deleted flag (read-only). The app layout's one flock read:
 * the service keeps the active ones for both the onboarding guard and the shell. `getFlocksByUserId` (the legacy
 * /app/flocks list) neither filters nor selects `deleted`.
 */
export async function getFlockStatesByUserId(
  dbOrTx: DBOrTx,
  userId: string,
): Promise<{ id: string; name: string; deleted: boolean | null }[]> {
  return dbOrTx
    .select({ id: flock.id, name: flock.name, deleted: flock.deleted })
    .from(flock)
    .where(eq(flock.userId, userId));
}

/**
 * Create a new flock and return the inserted record.
 */
export async function createFlock(
  dbOrTx: DBOrTx,
  data: {
    id: string;
    name: string;
    description: string;
    type: string;
    imageUrl: string | null;
    userId: string;
  },
) {
  return dbOrTx
    .insert(flock)
    .values([
      {
        ...data,
        imageUrl: data.imageUrl || "",
        userId: data.userId,
      },
    ])
    .returning();
}

/**
 * Update an existing flock by ID and return the updated record.
 */
export async function updateFlock(
  dbOrTx: DBOrTx,
  id: string,
  data: {
    name: string;
    description: string;
    type: string;
    imageUrl: string | null;
    zip?: string;
  },
) {
  const { zip, ...rest } = data;
  return dbOrTx
    .update(flock)
    .set({
      ...rest,
      imageUrl: data.imageUrl || "",
      // Omitted when not sent, so a save that doesn't know the ZIP leaves the stored one alone.
      ...(zip === undefined ? {} : { zip }),
    })
    .where(eq(flock.id, id))
    .returning();
}

/** The ZIP of flock `flockId`, only when `userId` owns it (deleted or not); undefined otherwise. */
export async function getFlockZip(dbOrTx: DBOrTx, flockId: string, userId: string) {
  const [row] = await dbOrTx
    .select({ zip: flock.zip })
    .from(flock)
    .where(and(eq(flock.id, flockId), eq(flock.userId, userId)))
    .limit(1);
  return row;
}

/** The flock `flockId`, only when `userId` owns it (deleted or not). */
export const ownedFlockQuery = (dbOrTx: DBOrTx, flockId: string, userId: string) =>
  dbOrTx
    .select()
    .from(flock)
    .where(and(eq(flock.id, flockId), eq(flock.userId, userId)))
    .limit(1);

/**
 * The deletes that remove a flock and everything in it: its egg logs, expenses, breeds and tasks, then the flock.
 * Every statement is scoped to the owner as well as the flock, so another user's flock is never touched.
 */
export function flockCascadeDeletes(dbOrTx: DBOrTx, flockId: string, userId: string) {
  const owned = () =>
    dbOrTx.select({ id: flock.id }).from(flock).where(and(eq(flock.id, flockId), eq(flock.userId, userId)));
  return [
    dbOrTx.delete(eggLog).where(and(eq(eggLog.flockId, flockId), inArray(eggLog.flockId, owned()))),
    dbOrTx.delete(expense).where(and(eq(expense.flockId, flockId), inArray(expense.flockId, owned()))),
    dbOrTx.delete(breed).where(and(eq(breed.flockId, flockId), inArray(breed.flockId, owned()))),
    dbOrTx.delete(task).where(and(eq(task.flockId, flockId), inArray(task.flockId, owned()))),
    dbOrTx.delete(flock).where(and(eq(flock.id, flockId), eq(flock.userId, userId))),
  ] as const;
}

/**
 * Deletes the user's flock with everything in it. Returns the flock as it was, or null when the user owns no such
 * flock (nothing is deleted then). Run it in a transaction so the cascade is all or nothing.
 */
export async function deleteFlock(dbOrTx: DBOrTx, flockId: string, userId: string) {
  const [existing] = await ownedFlockQuery(dbOrTx, flockId, userId);
  if (!existing) {
    return null;
  }
  for (const statement of flockCascadeDeletes(dbOrTx, flockId, userId)) {
    await statement;
  }
  return existing;
}

/**
 * Get basic flock data by ID with all breeds (including deleted).
 * Used for summary/overview screens where breed-level detail is needed
 * without filtering.
 */
export async function getFlockBasic(dbOrTx: DBOrTx, flockId: string) {
  return dbOrTx.query.flock.findFirst({
    where: eq(flock.id, flockId),
    with: { breeds: true },
  });
}

/**
 * Breeds of a flock ordered by id, optionally including deleted ones.
 */
export async function getFlockBreeds(
  dbOrTx: DBOrTx,
  flockId: string,
  includeDeleted: boolean,
) {
  return dbOrTx
    .select({
      id: breed.id,
      name: breed.name,
      breed: breed.breed,
      count: breed.count,
      averageProduction: breed.averageProduction,
      deleted: breed.deleted,
    })
    .from(breed)
    .where(
      includeDeleted
        ? eq(breed.flockId, flockId)
        : and(eq(breed.flockId, flockId), eq(breed.deleted, false)),
    )
    .orderBy(asc(breed.id));
}
