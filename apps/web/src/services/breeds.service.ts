import * as breedsRepo from "../data/breeds.repository";
import { db } from "@lib/db";
import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import { assertFlockOwner } from "./flocks.service";

/**
 * The flock a breed is stored in, once the caller is known to own it. A
 * missing breed and another user's breed are both NOT_FOUND.
 */
const assertBreedOwner = async (breedId: string, userId: string): Promise<string> => {
  const flockId = await breedsRepo.getBreedFlockId(db, breedId);
  if (!flockId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(flockId, userId);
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
  await assertFlockOwner(data.flockId, userId);
  const id = createId();
  return breedsRepo.createBreed(db, { id, ...data });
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
  const storedFlockId = await assertBreedOwner(data.id, userId);
  if (data.flockId !== storedFlockId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return breedsRepo.updateBreed(db, data);
};

export const deleteBreed = async (breedId: string, userId: string) => {
  await assertBreedOwner(breedId, userId);
  return breedsRepo.deleteBreed(db, breedId);
};
