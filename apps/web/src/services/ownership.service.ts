import * as ownershipRepo from "../data/ownership.repository";
import { db } from "@lib/db";
import { TRPCError } from "@trpc/server";
import { assertFlockOwner } from "./flocks.service";

/**
 * Ownership checks for ids that arrive from the client. A missing id and
 * another user's id are both NOT_FOUND, so a caller can't probe for ids.
 */

/** A task is owned through its flock. */
export const assertTaskOwner = async (taskId: string, userId: string): Promise<void> => {
  const found = await ownershipRepo.getTaskRef(db, taskId);
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(found.flockId, userId);
};

/** A breed is owned through its flock. */
export const assertBreedOwner = async (breedId: string, userId: string): Promise<void> => {
  const found = await ownershipRepo.getBreedRef(db, breedId);
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  await assertFlockOwner(found.flockId, userId);
};

export const assertNotificationOwner = async (
  notificationId: string,
  userId: string,
): Promise<void> => {
  const found = await ownershipRepo.getNotificationRef(db, notificationId);
  if (!found || found.userId !== userId) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
};
