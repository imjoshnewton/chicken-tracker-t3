import type { DateOnly } from "@flocknerd/shared";

export type ExpenseDraft = {
  flockId: string;
  amount: string;
  category: string;
  memo: string;
  /** null means "today", so an untouched date follows midnight rollover. */
  date: DateOnly | null;
};

export const DEFAULT_EXPENSE_CATEGORY = "feed";

export function emptyExpenseDraft(flockId: string): ExpenseDraft {
  return { flockId, amount: "", category: DEFAULT_EXPENSE_CATEGORY, memo: "", date: null };
}

/** The draft belongs to the flock it was started for: any other flock gets a fresh one. */
export function draftForFlock(draft: ExpenseDraft | null, flockId: string): ExpenseDraft {
  return draft && draft.flockId === flockId ? draft : emptyExpenseDraft(flockId);
}

/** A picked date is kept as picked; an untouched one is today. */
export function effectiveDate(draft: ExpenseDraft, today: DateOnly): DateOnly {
  return draft.date ?? today;
}
