import * as expensesRepo from "../data/expenses.repository";
import { db } from "@lib/db";
import { withUserWriteLock } from "../data/user-lock";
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

/**
 * Creates an entry only in one of the user's own flocks (NOT_FOUND otherwise),
 * under the user's write lock (FORBIDDEN once the account is being deleted).
 */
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
  return withUserWriteLock(db, userId, async (tx) => {
    await assertFlockOwner(data.flockId, userId, tx);
    const id = createId();
    return expensesRepo.createExpense(tx, {
      id,
      flockId: data.flockId,
      date: toDbDate(data.date),
      amount: data.amount,
      memo: data.memo,
      category: data.category,
    });
  });
};

/**
 * Deletes an entry only when it is in one of the user's own flocks, under the
 * user's write lock. A missing id and another user's entry are both NOT_FOUND
 * (never retried).
 */
export const deleteExpense = async (expenseId: string, userId: string) => {
  return withUserWriteLock(db, userId, async (tx) => {
    const [row] = await expensesRepo.deleteExpense(tx, expenseId, userId);
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return row;
  });
};

/**
 * Edits an entry only when it is in one of the user's own flocks; the entry
 * never moves to another flock. A missing id and another user's entry are
 * both NOT_FOUND (never retried). Runs under the user's write lock.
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
  return withUserWriteLock(db, userId, async (tx) => {
    const [row] = await expensesRepo.updateExpense(tx, input.id, userId, data);
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
    return row;
  });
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
