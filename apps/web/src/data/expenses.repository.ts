import { expense, flock } from "@lib/db/schema-postgres";
import { eq, and, desc, between, inArray, sql, gte, lt } from "drizzle-orm";
import { db } from "@lib/db";

type DBOrTx = typeof db;

/**
 * Get all expenses for a user across all flocks, paginated and ordered by date descending.
 */
export const getAllExpenses = async (
  dbOrTx: DBOrTx,
  userId: string,
  page: number,
  pageSize: number = 25,
) => {
  return dbOrTx
    .select({
      id: expense.id,
      date: expense.date,
      amount: expense.amount,
      category: expense.category,
      memo: expense.memo,
      flockId: expense.flockId,
    })
    .from(flock)
    .where(eq(flock.userId, userId))
    .innerJoin(expense, eq(expense.flockId, flock.id))
    .orderBy(desc(expense.date))
    .offset(page * pageSize)
    .limit(pageSize);
};

/**
 * Get expenses for a specific flock belonging to a user, paginated and ordered by date descending.
 */
export const getExpensesByFlock = async (
  dbOrTx: DBOrTx,
  userId: string,
  flockId: string,
  page: number,
  pageSize: number = 25,
) => {
  return dbOrTx
    .select({
      id: expense.id,
      date: expense.date,
      amount: expense.amount,
      category: expense.category,
      memo: expense.memo,
      flockId: expense.flockId,
    })
    .from(flock)
    .where(and(eq(flock.userId, userId), eq(flock.id, flockId)))
    .innerJoin(expense, eq(expense.flockId, flock.id))
    .orderBy(desc(expense.date))
    .offset(page * pageSize)
    .limit(pageSize);
};

/**
 * Get the total count of expenses across all flocks for a user.
 */
export const getAllExpenseCount = async (dbOrTx: DBOrTx, userId: string) => {
  const [result] = await dbOrTx
    .select({ count: sql<number>`count(*)` })
    .from(flock)
    .where(eq(flock.userId, userId))
    .innerJoin(expense, eq(expense.flockId, flock.id));
  return result ? result.count : 0;
};

/**
 * Get the total count of expenses for a specific flock belonging to a user.
 */
export const getExpenseCountByFlock = async (
  dbOrTx: DBOrTx,
  userId: string,
  flockId: string,
) => {
  const [result] = await dbOrTx
    .select({ count: sql<number>`count(*)` })
    .from(flock)
    .where(and(eq(flock.userId, userId), eq(flock.id, flockId)))
    .innerJoin(expense, eq(expense.flockId, flock.id));
  return result ? result.count : 0;
};

/**
 * Create a new expense record.
 */
export const createExpense = async (
  dbOrTx: DBOrTx,
  data: {
    id: string;
    flockId: string;
    date: string;
    amount: number;
    memo?: string;
    category: string;
  },
) => {
  return dbOrTx.insert(expense).values([data]);
};

/**
 * Deletes an expense only when it belongs to one of the user's flocks; returns
 * the deleted row, or nothing when the id is missing or belongs to another user.
 */
export const deleteExpense = (dbOrTx: DBOrTx, expenseId: string, userId: string) => {
  return dbOrTx
    .delete(expense)
    .where(
      and(
        eq(expense.id, expenseId),
        inArray(expense.flockId, dbOrTx.select({ id: flock.id }).from(flock).where(eq(flock.userId, userId))),
      ),
    )
    .returning();
};

export type ExpenseRow = typeof expense.$inferSelect;

/**
 * Updates an expense only when it belongs to one of the user's flocks that
 * isn't deleted; returns the updated row, or nothing when the id is missing,
 * belongs to another user or is in a deleted flock. The expense's flock is never changed.
 */
export const updateExpense = (
  dbOrTx: DBOrTx,
  expenseId: string,
  userId: string,
  data: { date: string; amount: number; category: string; memo: string | null },
) => {
  return dbOrTx
    .update(expense)
    .set({ date: data.date, amount: data.amount, category: data.category, memo: data.memo })
    .where(
      and(
        eq(expense.id, expenseId),
        inArray(
          expense.flockId,
          dbOrTx
            .select({ id: flock.id })
            .from(flock)
            .where(and(eq(flock.userId, userId), eq(flock.deleted, false))),
        ),
      ),
    )
    .returning();
};

export type FlockExpenseItem = {
  id: string;
  date: string;
  amount: number;
  category: string;
  memo: string | null;
};

/**
 * One page of a flock's expenses, newest first. Ties on a date are broken by
 * id so the order is total and offsets never repeat or skip a row.
 */
export const getFlockExpensePage = (
  dbOrTx: DBOrTx,
  flockId: string,
  offset: number,
  limit: number,
) => {
  return dbOrTx
    .select({
      id: expense.id,
      date: expense.date,
      amount: expense.amount,
      category: expense.category,
      memo: expense.memo,
    })
    .from(expense)
    .where(eq(expense.flockId, flockId))
    .orderBy(desc(expense.date), desc(expense.id))
    .limit(limit)
    .offset(offset);
};

/**
 * Get expenses grouped by month and category for a flock within a date range.
 */
export const getExpensesByMonth = async (
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) => {
  return dbOrTx
    .select({
      flockId: expense.flockId,
      category: expense.category,
      total: sql<number>`sum(${expense.amount})`,
      monthYear: sql<string>`concat(EXTRACT(MONTH FROM ${expense.date}), '/', EXTRACT(YEAR FROM ${expense.date}))`,
    })
    .from(expense)
    .where(and(eq(expense.flockId, flockId), between(expense.date, from, to)))
    .groupBy(
      expense.flockId,
      sql`concat(EXTRACT(MONTH FROM ${expense.date}), '/', EXTRACT(YEAR FROM ${expense.date}))`,
      expense.category,
    );
};

/**
 * Get expense totals grouped by category for a flock within a date range.
 */
export const getExpensesByCategory = async (
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) => {
  return dbOrTx
    .select({
      category: expense.category,
      amountByCategory: sql<number>`sum(${expense.amount})`,
    })
    .from(expense)
    .where(and(eq(expense.flockId, flockId), between(expense.date, from, to)))
    .groupBy(expense.category);
};

/**
 * Expense totals per category for a flock over the half-open range [from, to).
 */
export const getCategoryTotals = async (
  dbOrTx: DBOrTx,
  flockId: string,
  from: string,
  to: string,
) => {
  return dbOrTx
    .select({ category: expense.category, total: sql<string>`sum(${expense.amount})` })
    .from(expense)
    .where(and(eq(expense.flockId, flockId), gte(expense.date, from), lt(expense.date, to)))
    .groupBy(expense.category);
};
