"use server";

import * as expensesService from "../services/expenses.service";
import { revalidatePath } from "next/cache";
import { requireUserId } from "./require-user";

export async function deleteExpense(id: string) {
  const userId = await requireUserId();
  const result = await expensesService.deleteExpense(id, userId);
  revalidatePath(`/app/expenses`);
  return result;
}
