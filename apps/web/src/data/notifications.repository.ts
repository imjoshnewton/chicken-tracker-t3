import { notification } from "@lib/db/schema-postgres";
import { eq, and, desc, inArray, or } from "drizzle-orm";
import type { DBOrTx } from "@lib/db/types";

/** How many of the newest notifications the list shows whether read or not. */
const RECENT_COUNT = 10;
/** Upper bound on the list, so a very long unread backlog stays a bounded query. */
const LIST_CAP = 100;

/**
 * The caller's notification list: the newest few plus every unread one, newest first. The bell shows a dot for
 * any unread notification, so an unread one older than the newest few must still be listed, or nothing on the
 * screen could ever clear the dot.
 */
export const getNotificationsByUserId = (dbOrTx: DBOrTx, userId: string) => {
  const recentIds = dbOrTx
    .select({ id: notification.id })
    .from(notification)
    .where(eq(notification.userId, userId))
    .orderBy(desc(notification.date))
    .limit(RECENT_COUNT);
  return dbOrTx
    .select()
    .from(notification)
    .where(
      and(
        eq(notification.userId, userId),
        or(eq(notification.read, false), inArray(notification.id, recentIds)),
      ),
    )
    .orderBy(desc(notification.date))
    .limit(LIST_CAP);
};

export const getUnreadNotificationsByUserId = async (dbOrTx: DBOrTx, userId: string) => {
  return dbOrTx
    .select()
    .from(notification)
    .where(
      and(
        eq(notification.userId, userId),
        eq(notification.read, false),
      ),
    )
    .limit(10);
};

export const markNotificationAsRead = (dbOrTx: DBOrTx, notificationId: string, userId: string) => {
  return dbOrTx
    .update(notification)
    .set({ read: true })
    .where(and(eq(notification.id, notificationId), eq(notification.userId, userId)))
    .returning();
};
