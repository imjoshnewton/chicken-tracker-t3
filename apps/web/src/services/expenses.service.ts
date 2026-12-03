import * as expensesRepo from "../data/expenses.repository";
import { db } from "@lib/db";
import { executeWithRetry } from "@lib/db/utils";
import { createId } from "@paralleldrive/cuid2";
import { toDbDate } from "@lib/date-input";
import { TRPCError } from "@trpc/server";
import { PAGE_SIZE, toPage } from "@lib/page";
import { assertFlockOwner } from "./flocks.service";

export const getExpenses = async (userId: string, page: number, flockId?: string) => {
  let expenses;
  let count;
  if (flockId) {
    expenses = await expensesRepo.getExpensesByFlock(db, userId, flockId, page, PAGE_SIZE);
    count = await expensesRepo.getExpenseCountByFlock(db, userId, flockId);
  } else {
    expenses = await expensesRepo.getAllExpenses(db, userId, page, PAGE_SIZE);
    count = await expensesRepo.getAllExpenseCount(db, userId);
  }
  const totalPages = Math.ceil(count / PAGE_SIZE);
  return [expenses, totalPages] as const;
};

/** Creates an entry only in one of the user's own flocks (NOT_FOUND otherwise). */
export const createExpense = async (
  data: {
    flockId: string;
    date: Date | string;
    amount: number;
    memo?: string;
    category: string;
  },
  userId: string,
) => {
  await assertFlockOwner(data.flockId, userId);
  const id = createId();
  return expensesRepo.createExpense(db, {
    id,
    flockId: data.flockId,
    date: toDbDate(data.date),
    amount: data.amount,
    memo: data.memo,
    category: data.category,
  });
};

/**
 * Deletes an entry only when it is in one of the user's own flocks. A missing
 * id and another user's entry are both NOT_FOUND. The check is outside the
 * retry so a NOT_FOUND is never retried.
 */
export const deleteExpense = async (expenseId: string, userId: string) => {
  const result = await executeWithRetry(
    () => expensesRepo.deleteExpense(db, expenseId, userId),
    { maxRetries: 2, operation: "Delete expense" },
  );
  const row = result[0];
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return row;
};

/**
 * Edits an entry only when it is in one of the user's own flocks; the entry
 * never moves to another flock. A missing id and another user's entry are
 * both NOT_FOUND, thrown outside the retry so it is never retried.
 */
export const updateExpense = async (
  input: { id: string; date: string; amount: number; category: string; memo: string },
  userId: string,
): Promise<expensesRepo.ExpenseRow> => {
  const data = {
    date: input.date,
    amount: input.amount,
    category: input.category.trim(),
    memo: input.memo.trim() || null,
  };
  const result = await executeWithRetry(
    () => expensesRepo.updateExpense(db, input.id, userId, data),
    { maxRetries: 2, operation: "Update expense" },
  );
  const row = result[0];
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return row;
};

/**
 * One page of the flock's History entries for an infinite query: `cursor` is
 * the page number, `nextCursor` is null on the last page.
 */
export const getFlockExpensePage = async (p: {
  userId: string;
  flockId: string;
  cursor: number;
}): Promise<{ items: expensesRepo.FlockExpenseItem[]; nextCursor: number | null }> => {
  await assertFlockOwner(p.flockId, p.userId);
  const rows = await expensesRepo.getFlockExpensePage(db, p.flockId, p.cursor * PAGE_SIZE, PAGE_SIZE + 1);
  return toPage(rows, p.cursor, PAGE_SIZE);
};
