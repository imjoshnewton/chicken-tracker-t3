import type { DateOnly } from "@flocknerd/shared";

import type { ExpenseUpdateInput } from "./expenseEdit";
import type { HistoryEgg, HistoryExpense } from "./history";
import type { LogUpdateInput } from "./logEdit";

/**
 * Cached History pages with the saved row put in place of the cached one (same id), so a reopen before the refresh
 * lands shows what was saved. Only a row cached on the same day is replaced: History's merge reads how far the pages
 * reach from their oldest row, so a row that moved days is left for the refetch. Untouched otherwise.
 */
export function replaceHistoryItem<D extends { pages: { items: { id: string; date: string }[] }[] }>(
  data: D | undefined,
  item: D["pages"][number]["items"][number],
): D | undefined {
  if (!data) return data;
  let found = false;
  const pages = data.pages.map((page) => {
    if (!page.items.some((i) => i.id === item.id && i.date === item.date)) return page;
    found = true;
    return { ...page, items: page.items.map((i) => (i.id === item.id && i.date === item.date ? item : i)) };
  });
  return found ? { ...data, pages } : data;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isNullableString = (v: unknown): v is string | null => v === null || typeof v === "string";
const orNull = (s: string): string | null => s.trim() || null;

/** The saved expense as History shows it: the update's returned row, else the submitted values as stored. */
export function savedExpenseItem(row: unknown, input: ExpenseUpdateInput): HistoryExpense {
  if (
    isRecord(row) &&
    row.id === input.id &&
    typeof row.date === "string" &&
    typeof row.amount === "number" &&
    typeof row.category === "string" &&
    isNullableString(row.memo)
  ) {
    return { id: input.id, date: row.date as DateOnly, amount: row.amount, category: row.category, memo: row.memo };
  }
  return {
    id: input.id,
    date: input.date,
    amount: input.amount,
    category: input.category.trim(),
    memo: orNull(input.memo),
  };
}

/** The saved egg log as History shows it: the update's returned row, else the submitted values as stored. */
export function savedLogItem(row: unknown, input: LogUpdateInput): HistoryEgg {
  if (
    isRecord(row) &&
    row.id === input.id &&
    typeof row.date === "string" &&
    typeof row.count === "number" &&
    isNullableString(row.breedId) &&
    isNullableString(row.notes)
  ) {
    return { id: input.id, date: row.date as DateOnly, count: row.count, breedId: row.breedId, notes: row.notes };
  }
  return { id: input.id, date: input.date, count: input.count, breedId: input.breedId, notes: orNull(input.notes) };
}
