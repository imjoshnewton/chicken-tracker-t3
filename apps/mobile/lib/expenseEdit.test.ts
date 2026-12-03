import { describe, expect, it } from "bun:test";

import { TRPCClientError } from "@trpc/client";

import type { ExpenseDraft } from "./addDraft";
import {
  EXPENSE_ERROR_MESSAGES,
  expenseDraftError,
  expenseEditDraft,
  expenseEditFailure,
  expenseUpdateInput,
  formatAmountInput,
  type ExpenseEditTarget,
} from "./expenseEdit";

const target: ExpenseEditTarget = {
  id: "e1",
  flockId: "f1",
  date: "2026-11-30",
  amount: 12.5,
  category: "feed",
  memo: null,
};

function draft(p: Partial<ExpenseDraft> = {}): ExpenseDraft {
  return { flockId: "f1", amount: "12.50", category: "feed", memo: "", date: "2026-11-30", ...p };
}

describe("formatAmountInput", () => {
  it("shows cents only when there are any", () => {
    expect(formatAmountInput(12.5)).toBe("12.50");
    expect(formatAmountInput(3)).toBe("3");
    expect(formatAmountInput(0.05)).toBe("0.05");
    expect(formatAmountInput(1000000)).toBe("1000000");
    expect(formatAmountInput(19.99)).toBe("19.99");
  });
});

describe("expenseEditDraft", () => {
  it("fills the draft from the expense", () => {
    expect(expenseEditDraft(target)).toEqual({
      flockId: "f1",
      amount: "12.50",
      category: "feed",
      memo: "",
      date: "2026-11-30",
    });
  });

  it("keeps a memo and the category", () => {
    const d = expenseEditDraft({ ...target, amount: 3, memo: "Layer pellets", category: "bedding" });
    expect(d.amount).toBe("3");
    expect(d.memo).toBe("Layer pellets");
    expect(d.category).toBe("bedding");
  });
});

describe("expenseDraftError", () => {
  it("allows exactly $1,000,000 and refuses a cent more", () => {
    expect(expenseDraftError(draft({ amount: "1000000" }))).toBeNull();
    expect(expenseDraftError(draft({ amount: "1000000.01" }))).toBe("amountMax");
  });

  it("allows a 500-character note and refuses 501, leaving the text as typed", () => {
    expect(expenseDraftError(draft({ memo: "a".repeat(500) }))).toBeNull();
    const long = draft({ memo: "a".repeat(501) });
    expect(expenseDraftError(long)).toBe("memo");
    expect(long.memo).toHaveLength(501);
  });

  it("measures the trimmed note", () => {
    expect(expenseDraftError(draft({ memo: `  ${"a".repeat(500)}  ` }))).toBeNull();
  });

  it("reports an unreadable amount", () => {
    expect(expenseDraftError(draft({ amount: "abc" }))).toBe("amount");
    expect(expenseDraftError(draft({ amount: "" }))).toBe("amount");
  });

  it("has the shared messages", () => {
    expect(EXPENSE_ERROR_MESSAGES.amountMax).toBe("Enter an amount up to $1,000,000.");
    expect(EXPENSE_ERROR_MESSAGES.memo).toBe("Keep the note under 500 characters.");
  });
});

describe("expenseUpdateInput", () => {
  it("sends the draft's values with a trimmed memo", () => {
    expect(expenseUpdateInput(target, draft({ amount: "14", memo: " grit ", date: "2026-11-28", category: "other" })))
      .toEqual({ id: "e1", date: "2026-11-28", amount: 14, category: "other", memo: "grit" });
  });

  it("always sends the memo, empty included", () => {
    const input = expenseUpdateInput(target, draft({ memo: "   " }));
    expect(input?.memo).toBe("");
    expect(input && "flockId" in input).toBe(false);
  });

  it("is null for an unreadable or too-large amount and a too-long note", () => {
    expect(expenseUpdateInput(target, draft({ amount: "abc" }))).toBeNull();
    expect(expenseUpdateInput(target, draft({ amount: "1000000.01" }))).toBeNull();
    expect(expenseUpdateInput(target, draft({ memo: "a".repeat(501) }))).toBeNull();
  });
});

describe("expenseEditFailure", () => {
  const serverError = (code: string) =>
    TRPCClientError.from({ error: { message: "x", code: -32004, data: { code, httpStatus: 404 } } });

  it("NOT_FOUND means the expense was deleted", () => {
    expect(expenseEditFailure(serverError("NOT_FOUND"))).toBe("deleted");
  });

  it("anything else failed", () => {
    expect(expenseEditFailure(serverError("INTERNAL_SERVER_ERROR"))).toBe("failed");
    expect(expenseEditFailure(new Error("Network request failed"))).toBe("failed");
    expect(expenseEditFailure(undefined)).toBe("failed");
  });
});
