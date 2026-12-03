"use server";

import * as notificationsService from "../services/notifications.service";
import { revalidatePath } from "next/cache";
import { currentUsr } from "@lib/auth";

export async function markNotificationAsRead(input: { notificationId: string }) {
  const user = await currentUsr();
  if (!user.id) throw new Error("User id not found");
  const result = await notificationsService.markNotificationAsRead(input.notificationId, user.id);
  revalidatePath(`/app/flocks`);
  return result;
}
