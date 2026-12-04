import * as breedsRepo from "../data/breeds.repository";
import { db } from "@lib/db";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import type { DBOrTx } from "@lib/db/types";
import { withUserWriteLock } from "../data/user-lock";
import { assertFlockOwner } from "./flocks.service";

/**
 * The flock a breed is stored in, once the caller is known to own it. A
 * missing breed and another user's breed are both NOT_FOUND. The writes below
 * run it, and their write, under the user's write lock.
 */
const assertBreedOwner = async (tx: DBOrTx, breedId: string, userId: string): Promise<string> => {
  const flockId = await breedsRepo.getBreedFlockId(tx, breedId);
  if (!flockId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(flockId, userId, tx);
  return flockId;
};

export const createBreed = async (
  data: {
    name: string;
    breed: string;
    description?: string;
    count: number;
    averageProduction: number;
    imageUrl?: string;
    flockId: string;
  },
  userId: string,
) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertFlockOwner(data.flockId, userId, tx);
    const id = createId();
    return breedsRepo.createBreed(tx, { id, ...data });
  });
};

/**
 * Updates the caller's breed. A breed can't move to another flock: an input
 * flockId other than the stored one is NOT_FOUND.
 */
export const updateBreed = async (
  data: {
    id: string;
    name?: string | null;
    breed: string;
    description: string;
    count: number;
    averageProduction: number;
    imageUrl: string;
    flockId: string;
  },
  userId: string,
) => {
  return withUserWriteLock(db, userId, async (tx) => {
    const storedFlockId = await assertBreedOwner(tx, data.id, userId);
    if (data.flockId !== storedFlockId) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return breedsRepo.updateBreed(tx, data);
  });
};

export const deleteBreed = async (breedId: string, userId: string) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertBreedOwner(tx, breedId, userId);
    return breedsRepo.deleteBreed(tx, breedId);
  });
};
