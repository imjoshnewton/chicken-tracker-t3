import { describe, expect, test } from "bun:test";
import { emptyExpenseForm, expenseSubmission } from "./add-forms";

const TODAY = "2026-12-03";

describe("expenseSubmission", () => {
  test("an empty form starts on feed with the date following today", () => {
    expect(emptyExpenseForm()).toEqual({ amountText: "", category: "feed", memo: "", date: null });
  });

  test("a typed amount on an untouched date submits today, a blank memo is omitted", () => {
    const r = expenseSubmission({ ...emptyExpenseForm(), amountText: "29.00", memo: "  " }, "f1", TODAY);
    expect(r).toEqual({ ok: true, input: { flockId: "f1", date: TODAY, amount: 29, category: "feed" } });
    expect(r.ok && "memo" in r.input).toBe(false);
  });

  test("a memo is trimmed", () => {
    const r = expenseSubmission({ ...emptyExpenseForm(), amountText: "5", memo: "  Layer feed " }, "f1", TODAY);
    expect(r.ok && r.input.memo).toBe("Layer feed");
  });

  for (const amountText of ["0", "", "abc"]) {
    test(`amount ${JSON.stringify(amountText)} is rejected`, () => {
      expect(expenseSubmission({ ...emptyExpenseForm(), amountText }, "f1", TODAY)).toEqual({ ok: false, error: "amount" });
    });
  }

  test("a date after today is rejected", () => {
    expect(expenseSubmission({ ...emptyExpenseForm(), amountText: "3", date: "2026-12-04" }, "f1", TODAY)).toEqual({
      ok: false,
      error: "date",
    });
  });

  test("a cleared date is rejected", () => {
    expect(expenseSubmission({ ...emptyExpenseForm(), amountText: "3", date: "" }, "f1", TODAY)).toEqual({
      ok: false,
      error: "date",
    });
  });

  test("a picked past date is kept", () => {
    const r = expenseSubmission({ ...emptyExpenseForm(), amountText: "3", date: "2026-11-30" }, "f1", TODAY);
    expect(r.ok && r.input.date).toBe("2026-11-30");
  });
});
