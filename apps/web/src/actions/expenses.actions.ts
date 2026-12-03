"use server";

import * as expensesService from "../services/expenses.service";
import { revalidatePath } from "next/cache";
import { currentUsr } from "@lib/auth";

export async function deleteExpense(id: string) {
  const user = await currentUsr();
  if (!user?.id) {
    throw new Error("Unauthorized");
  }
  const result = await expensesService.deleteExpense(id, user.id);
  revalidatePath(`/app/expenses`);
  return result;
}
