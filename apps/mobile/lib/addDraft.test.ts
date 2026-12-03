import { describe, expect, it } from "bun:test";
import type { DateOnly } from "@flocknerd/shared";
import { draftForFlock, effectiveDate, emptyExpenseDraft } from "./addDraft";

describe("addDraft", () => {
  it("starts empty with feed and no picked date", () => {
    expect(emptyExpenseDraft("a")).toEqual({ flockId: "a", amount: "", category: "feed", memo: "", date: null });
  });
  it("keeps the draft for the same flock", () => {
    const d = { ...emptyExpenseDraft("a"), amount: "12.50" };
    expect(draftForFlock(d, "a")).toBe(d);
  });
  it("gives another flock a fresh draft and never leaks values", () => {
    const d = { ...emptyExpenseDraft("a"), amount: "12.50", memo: "hay" };
    expect(draftForFlock(d, "b")).toEqual(emptyExpenseDraft("b"));
    expect(draftForFlock(null, "b")).toEqual(emptyExpenseDraft("b"));
  });
  it("follows today until a date is picked", () => {
    const d = emptyExpenseDraft("a");
    expect(effectiveDate(d, "2026-12-02" as DateOnly)).toBe("2026-12-02");
    expect(effectiveDate(d, "2026-12-03" as DateOnly)).toBe("2026-12-03");
    expect(effectiveDate({ ...d, date: "2026-11-30" as DateOnly }, "2026-12-03" as DateOnly)).toBe("2026-11-30");
  });
  it("pick today, reopen after midnight: the picked day is kept", () => {
    // AddSheet stores every picked day as picked, today included (null only means "never touched").
    const picked = { ...emptyExpenseDraft("a"), date: "2026-12-02" as DateOnly };
    expect(effectiveDate(picked, "2026-12-02" as DateOnly)).toBe("2026-12-02");
    const reopened = draftForFlock(picked, "a");
    expect(effectiveDate(reopened, "2026-12-03" as DateOnly)).toBe("2026-12-02");
  });
  it("an untouched date reopened after midnight is the new today", () => {
    const reopened = draftForFlock(emptyExpenseDraft("a"), "a");
    expect(effectiveDate(reopened, "2026-12-03" as DateOnly)).toBe("2026-12-03");
  });
});
