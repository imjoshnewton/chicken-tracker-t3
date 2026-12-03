import { eggLog, flock } from "@lib/db/schema-postgres";
import { eq, and, asc, desc, between, inArray, sql, gte, lt } from "drizzle-orm";
import { db } from "@lib/db";

type DBOrTx = typeof db;

export async function getLogsByUserId(
  dbOrTx: DBOrTx,
  userId: string,
  page: number,
  pageSize: number = 25,
) {
  return dbOrTx
    .select({
      id: eggLog.id,
      date: eggLog.date,
      count: eggLog.count,
      flockId: flock.id,
      notes: eggLog.notes,
      breedId: eggLog.breedId,
    })
    .from(flock)
    .where(eq(flock.userId, userId))
    .innerJoin(eggLog, eq(eggLog.flockId, flock.id))
    .orderBy(desc(eggLog.date))
    .offset(page * pageSize)
    .limit(pageSize);
}

export async function getLogsByFlock(
  dbOrTx: DBOrTx,
  userId: string,
  flockId: string,
  page: number,
  pageSize: number = 25,
) {
  return dbOrTx
    .select({
      id: eggLog.id,
      date: eggLog.date,
      count: eggLog.count,
      flockId: flock.id,
      notes: eggLog.notes,
      breedId: eggLog.breedId,
    })
    .from(flock)
    .where(and(eq(flock.userId, userId), eq(flock.id, flockId)))
    .innerJoin(eggLog, eq(eggLog.flockId, flock.id))
    .orderBy(desc(eggLog.date))
    .offset(page * pageSize)
    .limit(pageSize);
}

export async function getLogCount(dbOrTx: DBOrTx, userId: string) {
  const [result] = await dbOrTx
    .select({ count: sql<number>`count(*)` })
    .from(flock)
    .where(eq(flock.userId, userId))
    .innerJoin(eggLog, eq(eggLog.flockId, flock.id));
  return result ? result.count : 0;
}

export async function getLogCountByFlock(
  dbOrTx: DBOrTx,
  userId: string,
  flockId: string,
) {
  const [result] = await dbOrTx
    .select({ count: sql<number>`count(*)` })
    .from(flock)
    .where(and(eq(flock.userId, userId), eq(flock.id, flockId)))
    .innerJoin(eggLog, eq(eggLog.flockId, flock.id));
  return result ? result.count : 0;
}

export async function createLog(
  dbOrTx: DBOrTx,
  data: {
    id: string;
    flockId: string;
    date: string;
    count: number;
    breedId?: string;
    notes?: string;
  },
) {
  return dbOrTx.insert(eggLog).values([data]);
}

/**
 * Deletes a log only when it belongs to one of the user's flocks; returns the
 * deleted row, or nothing when the id is missing or belongs to another user.
 */
export function deleteLog(dbOrTx: DBOrTx, logId: string, userId: string) {
  return dbOrTx
    .delete(eggLog)
    .where(
      and(
        eq(eggLog.id, logId),
        inArray(eggLog.flockId, dbOrTx.select({ id: flock.id }).from(flock).where(eq(flock.userId, userId))),
      ),
    )
    .returning();
}

export type EggLogRow = typeof eggLog.$inferSelect;

/** The flock id of a log in one of the user's live (not deleted) flocks, as a query (one row or none). */
export function ownedLogFlockIdQuery(dbOrTx: DBOrTx, logId: string, userId: string) {
  return dbOrTx
    .select({ flockId: eggLog.flockId })
    .from(eggLog)
    .innerJoin(flock, eq(flock.id, eggLog.flockId))
    .where(and(eq(eggLog.id, logId), eq(flock.userId, userId), eq(flock.deleted, false)))
    .limit(1);
}

/** The flock id of a log in one of the user's flocks; null when missing or another user's. */
export async function getOwnedLogFlockId(
  dbOrTx: DBOrTx,
  logId: string,
  userId: string,
): Promise<string | null> {
  const [row] = await ownedLogFlockIdQuery(dbOrTx, logId, userId);
  return row?.flockId ?? null;
}

/**
 * Updates a log only when it belongs to one of the user's flocks that isn't
 * deleted; returns the updated row, or nothing when the id is missing, belongs
 * to another user or is in a deleted flock.
 * The log's flock is never changed.
 */
export function updateLog(
  dbOrTx: DBOrTx,
  logId: string,
  userId: string,
  data: { date: string; count: number; breedId: string | null; notes: string | null },
) {
  return dbOrTx
    .update(eggLog)
    .set({ date: data.date, count: data.count, breedId: data.breedId, notes: data.notes })
    .where(
      and(
        eq(eggLog.id, logId),
        inArray(
          eggLog.flockId,
          dbOrTx
            .select({ id: flock.id })
            .from(flock)
            .where(and(eq(flock.userId, userId), eq(flock.deleted, false))),
        ),
      ),
    )
    .returning();
}

export type FlockLogItem = {
  id: string;
  date: string;
  count: number;
  breedId: string | null;
  notes: string | null;
};

/**
 * One page of a flock's egg logs, newest first. Ties on a date are broken by
 * id so the order is total and offsets never repeat or skip a row.
 */
export function getFlockLogPage(dbOrTx: DBOrTx, flockId: string, offset: number, limit: number) {
  return dbOrTx
    .select({
      id: eggLog.id,
      date: eggLog.date,
      count: eggLog.count,
      breedId: eggLog.breedId,
      notes: eggLog.notes,
    })
    .from(eggLog)
    .where(eq(eggLog.flockId, flockId))
    .orderBy(desc(eggLog.date), desc(eggLog.id))
    .limit(limit)
    .offset(offset);
}

export async function getLogsByFlockAndDateRange(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
  breedFilter?: string[],
) {
  return dbOrTx
    .select({ date: eggLog.date, count: eggLog.count })
    .from(eggLog)
    .where(
      and(
        eq(eggLog.flockId, flockId),
        between(eggLog.date, from, to),
        breedFilter ? inArray(eggLog.breedId, breedFilter) : undefined,
      ),
    )
    .orderBy(desc(eggLog.date));
}

export async function getAvgLogsByDateRange(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) {
  const [result] = await dbOrTx
    .select({ avg: sql<number>`avg(${eggLog.count})` })
    .from(eggLog)
    .where(and(eq(eggLog.flockId, flockId), between(eggLog.date, from, to)));
  return result;
}

export async function getBreedStatsByDateRange(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) {
  return dbOrTx
    .select({
      breedId: eggLog.breedId,
      avgCount: sql<number>`avg(${eggLog.count})`,
    })
    .from(eggLog)
    .where(and(eq(eggLog.flockId, flockId), between(eggLog.date, from, to)))
    .groupBy(eggLog.breedId)
    .orderBy(desc(sql`avg(${eggLog.count})`));
}

export async function getLogStatsByDateRange(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) {
  const logs = dbOrTx
    .select()
    .from(eggLog)
    .where(and(eq(eggLog.flockId, flockId), between(eggLog.date, from, to)))
    .as("logs");

  const [stats] = await dbOrTx
    .select({
      count: sql<number>`count(${eggLog.id})`,
      avg: sql<number>`avg(${eggLog.count})`,
      sum: sql<number>`sum(${eggLog.count})`,
      max: sql<number>`max(${eggLog.count})`,
    })
    .from(logs);

  return stats;
}

export async function getProductionByMonth(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) {
  return dbOrTx
    .select({
      flockId: eggLog.flockId,
      total: sql<number>`sum(${eggLog.count})`,
      monthYear: sql<string>`concat(EXTRACT(MONTH FROM ${eggLog.date}), '/', EXTRACT(YEAR FROM ${eggLog.date}))`,
    })
    .from(eggLog)
    .where(and(eq(eggLog.flockId, flockId), between(eggLog.date, from, to)))
    .groupBy(
      eggLog.flockId,
      sql`concat(EXTRACT(MONTH FROM ${eggLog.date}), '/', EXTRACT(YEAR FROM ${eggLog.date}))`,
    );
}

/**
 * Per-day egg totals for a flock over the half-open range [from, to).
 * `from` and `to` are `YYYY-MM-DD` strings; one row per day that has logs.
 */
export async function getDailyTotals(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) {
  return dbOrTx
    .select({ date: eggLog.date, total: sql<string>`sum(${eggLog.count})` })
    .from(eggLog)
    .where(and(eq(eggLog.flockId, flockId), gte(eggLog.date, from), lt(eggLog.date, to)))
    .groupBy(eggLog.date)
    .orderBy(asc(eggLog.date));
}

/**
 * Egg totals per breed for a flock over the half-open range [from, to).
 * Logs without a breed come back with `breedId: null`.
 */
export async function getBreedTotals(
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) {
  return dbOrTx
    .select({ breedId: eggLog.breedId, total: sql<string>`sum(${eggLog.count})` })
    .from(eggLog)
    .where(and(eq(eggLog.flockId, flockId), gte(eggLog.date, from), lt(eggLog.date, to)))
    .groupBy(eggLog.breedId);
}
