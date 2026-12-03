"use server";

import * as notificationsService from "../services/notifications.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function markNotificationAsRead(input: { notificationId: string }) {
  const userId = await requireUserId();
  const result = await notificationsService.markNotificationAsRead(input.notificationId, userId);
  revalidatePath(`/app/flocks`);
  return result;
}
