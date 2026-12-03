import * as usersRepo from "../data/users.repository";
import { db } from "@lib/db";
import { withTransaction } from "@lib/db/utils";
import { TRPCError } from "@trpc/server";
import { assertFlockOwner } from "./flocks.service";

export const getUserByClerkId = async (clerkId: string) => {
  return usersRepo.getUserByClerkId(db, clerkId);
};

export const updateUser = async (userId: string, data: { name: string; image: string }) => {
  return withTransaction(async (tx) => {
    const result = await usersRepo.updateUser(tx, userId, data);
    return result[0];
  }, { maxRetries: 2, operation: "Update user" });
};

export const setDefaultFlock = async (userId: string, flockId: string) => {
  await assertFlockOwner(flockId, userId);
  return usersRepo.setDefaultFlock(db, userId, flockId);
};

// auth.getUser only ever describes the signed-in user: an empty clerk id or one
// of the session user's own ids returns the session user, anything else is
// NOT_FOUND (no lookup of other users).
export const sessionUserFor = <
  U extends { clerkId: string | null; secondaryClerkId: string | null },
>(
  clerkId: string,
  sessionUser: U,
): U => {
  if (
    clerkId === "" ||
    clerkId === sessionUser.clerkId ||
    clerkId === sessionUser.secondaryClerkId
  ) {
    return sessionUser;
  }
  throw new TRPCError({ code: "NOT_FOUND" });
};
