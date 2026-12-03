import * as notificationsRepo from "../data/notifications.repository";
import { db } from "@lib/db";
import { withUserWriteLock } from "../data/user-lock";
import { TRPCError } from "@trpc/server";

export const getUserNotifications = async (userId: string) => {
  return notificationsRepo.getNotificationsByUserId(db, userId);
};

export const getUnreadNotifications = async (userId: string) => {
  return notificationsRepo.getUnreadNotificationsByUserId(db, userId);
};

/** Marks the caller's own notification read, under their write lock. Not theirs (or missing): NOT_FOUND. */
export const markNotificationAsRead = async (notificationId: string, userId: string) => {
  return withUserWriteLock(db, userId, async (tx) => {
    const [row] = await notificationsRepo.markNotificationAsRead(tx, notificationId, userId);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return row;
  });
};
