import * as flocksRepo from "../data/flocks.repository";
import { db } from "@lib/db";
import type { DBOrTx } from "@lib/db/types";
import { withUserWriteLock } from "../data/user-lock";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { describeError } from "@lib/describe-error";
import { photoStore } from "@lib/firebase-admin";
import {
  flockDeletionRecordPath,
  summaryImagePrefix,
  type FlockDeletionRecord,
} from "@lib/summary-images";

export const getUserFlocks = async (userId: string) => {
  return flocksRepo.getFlocksByUserId(db, userId);
};

/**
 * The app layout's flocks from one read, through one filter: the active ones (not archived; a legacy `null` counts as
 * active). The shell offers only these, so a stale cookie or default naming an archived flock falls through to an
 * active one; the onboarding guard takes their ids. The legacy /app/flocks list keeps its own `getUserFlocks` query.
 */
export const getUserFlockStates = async (
  userId: string,
): Promise<{ flocks: { id: string; name: string }[]; activeFlockIds: string[] }> => {
  const rows = await flocksRepo.getFlockStatesByUserId(db, userId);
  const active = rows.filter((row) => row.deleted !== true);
  return {
    flocks: active.map(({ id, name }) => ({ id, name })),
    activeFlockIds: active.map((row) => row.id),
  };
};

export const getUserFlockLandingPath = async (userId: string) => {
  const flocks = await getUserFlocks(userId);
  const [singleFlock] = flocks;

  if (flocks.length === 1 && singleFlock) {
    return `/app/flocks/${singleFlock.id}`;
  }

  return "/app/flocks";
};

/** NOT_FOUND unless the (not deleted) flock is the user's. Writes pass their locked transaction as `dbOrTx`. */
export const assertFlockOwner = async (flockId: string, userId: string, dbOrTx: DBOrTx = db): Promise<void> => {
  const found = await flocksRepo.getFlockBasic(dbOrTx, flockId);
  if (!found || found.deleted || found.userId !== userId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
};

export type FlockBreed = {
  id: string;
  label: string;
  count: number;
  averageProduction: number;
  deleted: boolean;
};

export const getFlockBreeds = async (params: {
  userId: string;
  flockId: string;
  includeDeleted: boolean;
}): Promise<FlockBreed[]> => {
  await assertFlockOwner(params.flockId, params.userId);
  const rows = await flocksRepo.getFlockBreeds(db, params.flockId, params.includeDeleted);
  return rows.map((row) => ({
    id: row.id,
    label: row.name ? row.name : row.breed,
    count: row.count,
    averageProduction: row.averageProduction,
    deleted: row.deleted,
  }));
};

/** The flock's ZIP ("" when unset); "Flock not found" unless the user owns the flock. */
export const getFlockLocation = async (flockId: string, userId: string): Promise<{ zip: string }> => {
  const row = await flocksRepo.getFlockZip(db, flockId, userId);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Flock not found" });
  return { zip: row.zip ?? "" };
};

export const getFlockById = async (flockId: string) => {
  return flocksRepo.getFlockById(db, flockId);
};

export const getFlockWithTasks = async (flockId: string, userId: string) => {
  await assertFlockOwner(flockId, userId);
  const [flockData, taskData] = await Promise.all([
    flocksRepo.getFlockById(db, flockId),
    flocksRepo.getFlockTasks(db, flockId),
  ]);
  return { flockData, taskData };
};

export const getFlockBasic = async (flockId: string) => {
  return flocksRepo.getFlockBasic(db, flockId);
};

export const createFlock = async (data: {
  name: string;
  description: string;
  type: string;
  imageUrl: string | null;
  userId: string;
}) => {
  const id = createId();
  return withUserWriteLock(db, data.userId, async (tx) => {
    const result = await flocksRepo.createFlock(tx, { ...data, id });
    return result[0];
  });
};

export const updateFlock = async (id: string, userId: string, data: {
  name: string;
  description: string;
  type: string;
  imageUrl: string | null;
  zip?: string;
}) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertFlockOwner(id, userId, tx);
    const result = await flocksRepo.updateFlock(tx, id, data);
    return result[0];
  });
};

/**
 * How long each storage step of a flock deletion may take. The Storage SDK's own retry budget runs to minutes,
 * and neither step may hold up the delete or its answer; a timeout counts as that step failing.
 */
export const FLOCK_STORAGE_TIMEOUT_MS = 5_000;

/** A storage step took longer than its deadline. The request itself may still complete. */
class FlockStorageTimeoutError extends Error {
  constructor(operation: string) {
    super(`Storage ${operation} timed out`);
    this.name = "FlockStorageTimeoutError";
  }
}

function withTimeout<T>(operation: string, ms: number, run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new FlockStorageTimeoutError(operation)), ms);
  });
  return Promise.race([run(), timeout]).finally(() => clearTimeout(timer));
}

/**
 * Deletes the user's flock and everything in it, under their lock. Not theirs (or gone): "Could not find flock."
 * The flock's month summary images (`summary-images/{flockId}…`) are keyed only by the flock, so before the delete
 * their prefix is recorded under the owner; after the commit they are swept and the record dropped (only once the
 * sweep completed). Storage never blocks the delete: each step has a `FLOCK_STORAGE_TIMEOUT_MS` deadline; a failed
 * or timed-out record write logs `flock_summary_record_failed` and the delete and sweep go ahead; a failed or
 * timed-out sweep logs `flock_summary_sweep_failed` and keeps the record, which an account deletion's marker picks
 * up. Storage is never called inside the lock.
 */
export const deleteFlock = async (
  flockId: string,
  userId: string,
  opts: { storageTimeoutMs?: number } = {},
) => {
  const timeoutMs = opts.storageTimeoutMs ?? FLOCK_STORAGE_TIMEOUT_MS;
  const recordPath = flockDeletionRecordPath(userId, flockId);
  // Set only once the flock is known to be the caller's: only then are its summary images swept.
  let verified: Awaited<ReturnType<typeof photoStore>> = null;
  try {
    await withTimeout("flock summary record", timeoutMs, async () => {
      const candidate = await photoStore();
      const found = candidate ? await flocksRepo.getFlockBasic(db, flockId) : undefined;
      if (candidate && found && found.userId === userId) {
        verified = candidate;
        const record: FlockDeletionRecord = { userId, flockId, prefixes: [summaryImagePrefix(flockId)] };
        await candidate.writeJson(recordPath, record);
      }
    });
  } catch (error) {
    console.warn("flock_summary_record_failed", { flockId, error: describeError(error) });
  }
  const store = verified as Awaited<ReturnType<typeof photoStore>>;

  const flock = await withUserWriteLock(db, userId, async (tx) => {
    const deleted = await flocksRepo.deleteFlock(tx, flockId, userId);
    if (!deleted) throw new Error("Could not find flock.");
    return deleted;
  });

  if (store) {
    try {
      await withTimeout("flock summary sweep", timeoutMs, async () => {
        await store.deletePrefix(summaryImagePrefix(flockId));
        // Dropped only after the sweep completed.
        await store.deleteObject(recordPath);
      });
    } catch (error) {
      console.warn("flock_summary_sweep_failed", { flockId, error: describeError(error) });
    }
  }
  return flock;
};
