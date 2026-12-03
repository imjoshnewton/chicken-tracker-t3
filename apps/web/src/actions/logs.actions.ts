"use server";

import * as logsService from "../services/logs.service";
import { revalidatePath } from "next/cache";
import { currentUsr } from "@lib/auth";

export async function deleteLog(id: string) {
  const user = await currentUsr();
  if (!user?.id) {
    throw new Error("Unauthorized");
  }
  const result = await logsService.deleteLog(id, user.id);
  revalidatePath(`/app/logs`);
  return result;
}
