"use server";

import * as notificationsService from "../services/notifications.service";
import { assertNotificationOwner } from "../services/ownership.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function markNotificationAsRead(input: { notificationId: string }) {
  const userId = await requireUserId();
  await assertNotificationOwner(input.notificationId, userId);
  const result = await notificationsService.markNotificationAsRead(input.notificationId);
  revalidatePath(`/app/flocks`);
  return result;
}
