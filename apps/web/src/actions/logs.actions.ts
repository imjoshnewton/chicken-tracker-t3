"use server";

import * as logsService from "../services/logs.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function deleteLog(id: string) {
  const userId = await requireUserId();
  const result = await logsService.deleteLog(id, userId);
  revalidatePath("/app/history");
  return result;
}
