"use server";

import * as usersService from "../services/users.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function updateUser(input: {
  /** Ignored: a user can only update their own profile. */
  userId?: string;
  name: string;
  image: string;
}) {
  const userId = await requireUserId();
  const result = await usersService.updateUser(userId, {
    name: input.name,
    image: input.image,
  });
  revalidatePath(`/app/settings`);
  revalidatePath(`/app/`);
  return result;
}
