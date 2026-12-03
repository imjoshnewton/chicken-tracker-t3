import {
  compareDateOnly,
  DEFAULT_EXPENSE_CATEGORY,
  isDateOnly,
  parseAmount,
  type DateOnly,
} from "@flocknerd/shared";

// ---------------------------------------------------------------------------------------------
// Expense

export type ExpenseFormState = {
  amountText: string;
  category: string;
  memo: string;
  /** `null` = never touched, so it follows today (also across midnight). */
  date: DateOnly | null;
};

export function emptyExpenseForm(): ExpenseFormState {
  return { amountText: "", category: DEFAULT_EXPENSE_CATEGORY, memo: "", date: null };
}

export type ExpenseInput = { flockId: string; date: DateOnly; amount: number; category: string; memo?: string };

export function expenseSubmission(
  s: ExpenseFormState,
  flockId: string,
  today: DateOnly,
): { ok: true; input: ExpenseInput } | { ok: false; error: "amount" | "date" } {
  const amount = parseAmount(s.amountText);
  if (amount === null || !(amount > 0)) return { ok: false, error: "amount" };
  const date = s.date ?? today;
  if (!isDateOnly(date) || compareDateOnly(date, today) > 0) return { ok: false, error: "date" };
  const memo = s.memo.trim();
  return {
    ok: true,
    input: { flockId, date, amount, category: s.category, ...(memo ? { memo } : {}) },
  };
}

export {
  choreFormFromTask,
  choreSubmission,
  choreUpdateInput,
  newChoreForm,
  type ChoreFormState,
  type ChoreInput,
  type EditableTask,
} from "@flocknerd/shared";
