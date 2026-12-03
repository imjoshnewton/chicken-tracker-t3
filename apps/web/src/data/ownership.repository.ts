import { breed, notification } from "@lib/db/schema-postgres";
import { eq } from "drizzle-orm";
import { db } from "@lib/db";

type DBOrTx = typeof db;

/**
 * The flock a breed belongs to, for ownership checks.
 */
export const getBreedRef = async (dbOrTx: DBOrTx, breedId: string) => {
  const [row] = await dbOrTx
    .select({ id: breed.id, flockId: breed.flockId })
    .from(breed)
    .where(eq(breed.id, breedId))
    .limit(1);
  return row;
};

/**
 * The user a notification belongs to, for ownership checks.
 */
export const getNotificationRef = async (dbOrTx: DBOrTx, notificationId: string) => {
  const [row] = await dbOrTx
    .select({ id: notification.id, userId: notification.userId })
    .from(notification)
    .where(eq(notification.id, notificationId))
    .limit(1);
  return row;
};
