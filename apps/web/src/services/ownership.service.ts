import * as ownershipRepo from "../data/ownership.repository";
import { db } from "@lib/db";
import { TRPCError } from "@trpc/server";
import type { DBOrTx } from "@lib/db/types";
import { assertFlockOwner } from "./flocks.service";

/**
 * Ownership checks for ids that arrive from the client. A missing id and
 * another user's id are both NOT_FOUND, so a caller can't probe for ids.
 * (Task ownership lives in tasks.service's assertTaskOwner.)
 */

/** A breed is owned through its flock. */
export const assertBreedOwner = async (breedId: string, userId: string, dbOrTx: DBOrTx = db): Promise<void> => {
  const found = await ownershipRepo.getBreedRef(dbOrTx, breedId);
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(found.flockId, userId, dbOrTx);
};

export const assertNotificationOwner = async (
  notificationId: string,
  userId: string,
  dbOrTx: DBOrTx = db,
): Promise<void> => {
  const found = await ownershipRepo.getNotificationRef(dbOrTx, notificationId);
  if (!found || found.userId !== userId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
};

/**
 * For pages: true when the user owns the (not deleted) flock, false when the
 * flock is missing or someone else's. Other errors propagate.
 */
export const ownsFlock = async (flockId: string, userId: string): Promise<boolean> => {
  try {
    await assertFlockOwner(flockId, userId);
    return true;
  } catch (error) {
    if (error instanceof TRPCError && error.code === "NOT_FOUND") {
      return false;
    }
    throw error;
  }
};
