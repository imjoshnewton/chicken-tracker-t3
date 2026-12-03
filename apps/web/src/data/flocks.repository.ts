import { flock, breed, task, user } from "@lib/db/schema-postgres";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@lib/db";

type DBOrTx = typeof db;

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
  },
) {
  return dbOrTx
    .update(flock)
    .set({
      ...data,
      imageUrl: data.imageUrl || "",
    })
    .where(eq(flock.id, id))
    .returning();
}

/**
 * Delete a flock by ID. Returns the flock record that existed before deletion.
 * Performs a select then delete so the caller can inspect what was removed.
 */
export async function deleteFlock(dbOrTx: DBOrTx, flockId: string) {
  const [existing] = await dbOrTx
    .select()
    .from(flock)
    .where(eq(flock.id, flockId));

  if (!existing) {
    return null;
  }

  await dbOrTx.delete(flock).where(eq(flock.id, flockId));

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
