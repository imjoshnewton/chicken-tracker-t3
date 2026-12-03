import * as usersRepo from "../data/users.repository";
import { db } from "@lib/db";
import { withUserWriteLock } from "../data/user-lock";
import { TRPCError } from "@trpc/server";
import { assertFlockOwner } from "./flocks.service";

export const getUserByClerkId = async (clerkId: string) => {
  return usersRepo.getUserByClerkId(db, clerkId);
};

export const updateUser = async (userId: string, data: { name: string; image: string }) => {
  return withUserWriteLock(db, userId, async (tx) => {
    const result = await usersRepo.updateUser(tx, userId, data);
    return result[0];
  });
};

export const setDefaultFlock = async (userId: string, flockId: string) => {
  return withUserWriteLock(db, userId, async (tx) => {
    await assertFlockOwner(flockId, userId, tx);
    return usersRepo.setDefaultFlock(tx, userId, flockId);
  });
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
