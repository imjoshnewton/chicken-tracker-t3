"use server";

import * as flocksService from "../services/flocks.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function createFlock(input: {
  /** Ignored: the flock always belongs to the signed-in user. */
  userId?: string;
  name: string;
  description: string;
  type: string;
  imageUrl: string;
}) {
  const userId = await requireUserId();
  const result = await flocksService.createFlock({
    userId,
    name: input.name,
    description: input.description,
    type: input.type,
    imageUrl: input.imageUrl || "",
  });
  if (!result) {
    throw new Error("Could not create flock.");
  }
  revalidatePath(`/app/flocks/`);
  revalidatePath("/app", "layout");
  return result;
}

export async function updateFlock(input: {
  id: string;
  name: string;
  description: string;
  type: string;
  imageUrl: string;
  zip?: string;
}) {
  const userId = await requireUserId();
  if (input.zip !== undefined && !/^(\d{5})?$/.test(input.zip)) {
    throw new Error("Enter a 5-digit ZIP code.");
  }
  const result = await flocksService.updateFlock(input.id, userId, {
    name: input.name,
    description: input.description,
    type: input.type,
    imageUrl: input.imageUrl || "",
    zip: input.zip,
  });
  if (!result) {
    throw new Error("Could not update flock.");
  }
  revalidatePath(`/app/flocks/`);
  revalidatePath(`/app/flocks/[flockId]`);
  revalidatePath("/app", "layout");
  return result;
}

export async function deleteFlock(input: { flockId: string }) {
  const userId = await requireUserId();
  await flocksService.assertFlockOwner(input.flockId, userId);
  const result = await flocksService.deleteFlock(input.flockId, userId);
  revalidatePath(`/app/flocks/`);
  revalidatePath(`/app/flocks/[flockId]`);
  revalidatePath("/app", "layout");
  return result;
}
