import { ENTRY_NOTE_MAX, EXPENSE_AMOUNT_MAX, type DateOnly } from "@flocknerd/shared";

import type { ExpenseDraft } from "./addDraft";
import { parseAmount } from "./amount";
import { isAlreadyDeleted } from "./historyFeed";

/** The saved expense an edit starts from. */
export type ExpenseEditTarget = {
  id: string;
  flockId: string;
  date: DateOnly;
  amount: number;
  category: string;
  memo: string | null;
};

/** What `expenses.updateExpense` takes: the row by id, never its flock. */
export type ExpenseUpdateInput = { id: string; date: DateOnly; amount: number; category: string; memo: string };

/** Why a draft can't be saved. `"amount"` (unreadable) keeps the button disabled; the others are said and shown. */
export type ExpenseDraftError = "amount" | "amountMax" | "memo";

/** The limits shared by Add and Edit, under the field they belong to. */
export const EXPENSE_ERROR_MESSAGES = {
  amountMax: "Enter an amount up to $1,000,000.",
  memo: "Keep the note under 500 characters.",
} as const;

export type ExpenseFieldError = keyof typeof EXPENSE_ERROR_MESSAGES;

/** `12.5` → `"12.50"`, `3` → `"3"`: whole dollars stay bare, anything else shows its cents. */
export function formatAmountInput(n: number): string {
  const cents = Math.round(n * 100);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** The edit form's starting values. The date counts as picked, so it never follows today. */
export function expenseEditDraft(t: ExpenseEditTarget): ExpenseDraft {
  return {
    flockId: t.flockId,
    amount: formatAmountInput(t.amount),
    category: t.category,
    memo: t.memo ?? "",
    date: t.date,
  };
}

export function expenseDraftError(d: ExpenseDraft): ExpenseDraftError | null {
  const amount = parseAmount(d.amount);
  if (amount === null) return "amount";
  if (amount > EXPENSE_AMOUNT_MAX) return "amountMax";
  if (d.memo.trim().length > ENTRY_NOTE_MAX) return "memo";
  return null;
}

/** The update for a valid draft, or null. The memo is always sent, trimmed, so clearing it clears it. */
export function expenseUpdateInput(t: ExpenseEditTarget, draft: ExpenseDraft): ExpenseUpdateInput | null {
  if (expenseDraftError(draft) !== null) return null;
  return {
    id: t.id,
    date: draft.date ?? t.date,
    amount: parseAmount(draft.amount)!,
    category: draft.category,
    memo: draft.memo.trim(),
  };
}

/** A NOT_FOUND answer means the expense is gone (deleted elsewhere, or not this user's). */
export function expenseEditFailure(e: unknown): "deleted" | "failed" {
  return isAlreadyDeleted(e) ? "deleted" : "failed";
}
