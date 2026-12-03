import * as flocksRepo from "../data/flocks.repository";
import { db } from "@lib/db";
import { withTransaction } from "@lib/db/utils";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";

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

export const assertFlockOwner = async (flockId: string, userId: string): Promise<void> => {
  const found = await flocksRepo.getFlockBasic(db, flockId);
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
  return withTransaction(async (tx) => {
    const result = await flocksRepo.createFlock(tx, { ...data, id });
    return result[0];
  }, { maxRetries: 3, operation: "Create flock" });
};

export const updateFlock = async (id: string, userId: string, data: {
  name: string;
  description: string;
  type: string;
  imageUrl: string | null;
}) => {
  // Outside the transaction so a NOT_FOUND is never retried.
  await assertFlockOwner(id, userId);
  return withTransaction(async (tx) => {
    const result = await flocksRepo.updateFlock(tx, id, data);
    return result[0];
  }, { maxRetries: 3, operation: "Update flock" });
};

export const deleteFlock = async (flockId: string) => {
  return withTransaction(async (tx) => {
    const flock = await flocksRepo.deleteFlock(tx, flockId);
    if (!flock) throw new Error("Could not find flock.");
    return flock;
  }, { maxRetries: 3, operation: "Delete flock" });
};
