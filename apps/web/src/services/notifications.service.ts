import * as notificationsRepo from "../data/notifications.repository";
import { db } from "@lib/db";
import { withTransaction } from "@lib/db/utils";
import { TRPCError } from "@trpc/server";

export const getUserNotifications = async (userId: string) => {
  return notificationsRepo.getNotificationsByUserId(db, userId);
};

export const getUnreadNotifications = async (userId: string) => {
  return notificationsRepo.getUnreadNotificationsByUserId(db, userId);
};

export const markNotificationAsRead = async (notificationId: string, userId: string) => {
  const updated = await withTransaction(
    (tx) => notificationsRepo.markNotificationAsRead(tx, notificationId, userId),
    { maxRetries: 2, operation: "Mark notification as read" },
  );
  // Thrown outside the transaction so a NOT_FOUND is never retried.
  const [row] = updated;
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
  return row;
};
