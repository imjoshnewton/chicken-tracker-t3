import * as logsRepo from "../data/logs.repository";
import * as breedsRepo from "../data/breeds.repository";
import { db } from "@lib/db";
import { withUserWriteLock } from "../data/user-lock";
import { createId } from "@paralleldrive/cuid2";
import { toDbDate } from "@lib/date-input";
import { TRPCError } from "@trpc/server";
import { PAGE_SIZE, toPage } from "@lib/page";
import { assertFlockOwner } from "./flocks.service";

export const getLogs = async (userId: string, page: number, flockId?: string) => {
  let logs;
  let count;
  if (flockId) {
    logs = await logsRepo.getLogsByFlock(db, userId, flockId, page, PAGE_SIZE);
    count = await logsRepo.getLogCountByFlock(db, userId, flockId);
  } else {
    logs = await logsRepo.getLogsByUserId(db, userId, page, PAGE_SIZE);
    count = await logsRepo.getLogCount(db, userId);
  }
  const totalPages = Math.ceil(count / PAGE_SIZE);
  return [logs, totalPages] as const;
};

/**
 * Creates an entry only in one of the user's own flocks; a breed, when given,
 * must belong to that flock. Both failures are NOT_FOUND. Runs under the
 * user's write lock (FORBIDDEN once the account is being deleted).
 */
export const createLog = async (
  data: {
    flockId: string;
    date: Date | string;
    count: number;
    breedId?: string;
    notes?: string;
  },
  userId: string,
) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertFlockOwner(data.flockId, userId, tx);
    if (data.breedId) {
      const breedFlockId = await breedsRepo.getBreedFlockId(tx, data.breedId);
      if (breedFlockId !== data.flockId) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
    }
    const id = createId();
    return logsRepo.createLog(tx, {
      id,
      flockId: data.flockId,
      date: toDbDate(data.date),
      count: data.count,
      breedId: data.breedId,
      notes: data.notes,
    });
  });
};

/**
 * Deletes an entry only when it is in one of the user's own flocks, under the
 * user's write lock. A missing id and another user's entry are both NOT_FOUND
 * (never retried).
 */
export const deleteLog = async (logId: string, userId: string) => {
  return withUserWriteLock(db, userId, async (tx) => {
    const [row] = await logsRepo.deleteLog(tx, logId, userId);
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return row;
  });
};

/** Trimmed text, or null when nothing is left. */
const optionalText = (value: string): string | null => value.trim() || null;

/**
 * Edits an entry only when it is in one of the user's own flocks; a breed,
 * when given, must belong to that same flock (a removed breed of the flock is
 * allowed). The entry never moves to another flock. Every failure is
 * NOT_FOUND (never retried). Runs under the user's write lock.
 */
export const updateLog = async (
  input: { id: string; date: string; count: number; breedId: string | null; notes: string },
  userId: string,
): Promise<logsRepo.EggLogRow> => {
  return withUserWriteLock(db, userId, async (tx) => {
    const flockId = await logsRepo.getOwnedLogFlockId(tx, input.id, userId);
    if (!flockId) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    if (input.breedId !== null) {
      const breedFlockId = await breedsRepo.getBreedFlockId(tx, input.breedId);
      if (breedFlockId !== flockId) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
    }
    const [row] = await logsRepo.updateLog(tx, input.id, userId, {
      date: input.date,
      count: input.count,
      breedId: input.breedId,
      notes: optionalText(input.notes),
    });
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return row;
  });
};

/**
 * One page of the flock's History entries for an infinite query: `cursor` is
 * the page number, `nextCursor` is null on the last page.
 */
export const getFlockLogPage = async (p: {
  userId: string;
  flockId: string;
  cursor: number;
}): Promise<{ items: logsRepo.FlockLogItem[]; nextCursor: number | null }> => {
  await assertFlockOwner(p.flockId, p.userId);
  const rows = await logsRepo.getFlockLogPage(db, p.flockId, p.cursor * PAGE_SIZE, PAGE_SIZE + 1);
  return toPage(rows, p.cursor, PAGE_SIZE);
};
