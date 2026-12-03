import { describe, expect, it } from "bun:test";

import {
  addDraftsReducer,
  choreDraftOf,
  emptyAddDrafts,
  expenseDraftOf,
  type AddDrafts,
  type AddDraftsEvent,
} from "./addDrafts";

// Local noon, so the default "tomorrow" never depends on the zone the test runs in.
const now = () => new Date(2026, 11, 3, 12, 0, 0);
const reduce = (s: AddDrafts, e: AddDraftsEvent) => addDraftsReducer(s, e, now);

describe("addDraftsReducer", () => {
  it("keeps each flock's expense draft apart", () => {
    let s = reduce(emptyAddDrafts, { type: "patchExpense", flockId: "A", patch: { amount: "12" } });
    s = reduce(s, { type: "patchExpense", flockId: "B", patch: { amount: "3.50" } });
    expect(expenseDraftOf(s, "A").amount).toBe("12");
    expect(expenseDraftOf(s, "A").flockId).toBe("A");
    expect(expenseDraftOf(s, "B").amount).toBe("3.50");
    expect(expenseDraftOf(s, "B").flockId).toBe("B");
  });

  it("returns an empty expense draft for a flock with none", () => {
    expect(expenseDraftOf(emptyAddDrafts, "A")).toEqual({
      flockId: "A",
      amount: "",
      category: "feed",
      memo: "",
      date: null,
    });
  });

  it("leaves a flock's expense draft alone when its chore draft changes, and the other way round", () => {
    let s = reduce(emptyAddDrafts, { type: "patchExpense", flockId: "A", patch: { amount: "12", memo: "feed" } });
    const expense = expenseDraftOf(s, "A");
    s = reduce(s, { type: "patchChore", flockId: "A", patch: { title: "Clean coop" } });
    expect(expenseDraftOf(s, "A")).toEqual(expense);
    expect(choreDraftOf(s, "A", now).title).toBe("Clean coop");

    const chore = choreDraftOf(s, "A", now);
    s = reduce(s, { type: "patchExpense", flockId: "A", patch: { amount: "13" } });
    expect(choreDraftOf(s, "A", now)).toEqual(chore);
    expect(expenseDraftOf(s, "A").amount).toBe("13");
  });

  it("clears only the saved flock's draft of the saved form", () => {
    let s = reduce(emptyAddDrafts, { type: "patchExpense", flockId: "A", patch: { amount: "12" } });
    s = reduce(s, { type: "patchChore", flockId: "A", patch: { title: "Water" } });
    s = reduce(s, { type: "patchExpense", flockId: "B", patch: { amount: "4" } });
    s = reduce(s, { type: "patchChore", flockId: "B", patch: { title: "Feed" } });

    s = reduce(s, { type: "savedExpense", flockId: "A" });
    expect(expenseDraftOf(s, "A").amount).toBe("");
    expect(choreDraftOf(s, "A", now).title).toBe("Water");
    expect(expenseDraftOf(s, "B").amount).toBe("4");
    expect(choreDraftOf(s, "B", now).title).toBe("Feed");

    s = reduce(s, { type: "savedChore", flockId: "B" });
    expect(choreDraftOf(s, "B", now).title).toBe("");
    expect(expenseDraftOf(s, "B").amount).toBe("4");
    expect(choreDraftOf(s, "A", now).title).toBe("Water");
  });

  it("starts a chore draft from the injected now: due tomorrow at 7:00, never repeats", () => {
    expect(choreDraftOf(emptyAddDrafts, "A", now)).toEqual({
      title: "",
      recurrence: "",
      dueDay: "2026-12-04",
      dueTime: "07:00",
      note: "",
    });
    const s = addDraftsReducer(emptyAddDrafts, { type: "patchChore", flockId: "A", patch: { title: "x" } }, () =>
      new Date(2026, 11, 31, 9, 0, 0),
    );
    expect(choreDraftOf(s, "A", now).dueDay).toBe("2027-01-01");
  });

  it("seeds a flock's new chore draft, but never changes one already started", () => {
    let s = reduce(emptyAddDrafts, { type: "seedChore", flockId: "A", patch: { recurrence: "weekly" } });
    expect(choreDraftOf(s, "A", now)).toEqual({ ...choreDraftOf(emptyAddDrafts, "A", now), recurrence: "weekly" });

    s = reduce(emptyAddDrafts, { type: "patchChore", flockId: "B", patch: { title: "Water" } });
    const seeded = reduce(s, { type: "seedChore", flockId: "B", patch: { recurrence: "weekly" } });
    expect(seeded).toBe(s);
    expect(choreDraftOf(seeded, "B", now).recurrence).toBe("");
  });

  it("edits an expense without touching any flock's create drafts", () => {
    let s = reduce(emptyAddDrafts, { type: "patchExpense", flockId: "A", patch: { amount: "12", memo: "feed" } });
    s = reduce(s, { type: "patchChore", flockId: "A", patch: { title: "Water" } });
    s = reduce(s, { type: "patchExpense", flockId: "B", patch: { amount: "4" } });
    const expense = JSON.parse(JSON.stringify(s.expense));
    const chore = JSON.parse(JSON.stringify(s.chore));
    expect(s.edit).toBeNull();

    const target = { id: "e1", flockId: "A", date: "2026-11-30", amount: 12.5, category: "feed", memo: null };
    s = reduce(s, { type: "startEdit", target });
    expect(s.edit).toEqual({
      target,
      draft: { flockId: "A", amount: "12.50", category: "feed", memo: "", date: "2026-11-30" },
    });
    s = reduce(s, { type: "patchEdit", patch: { amount: "99", memo: "grit" } });
    expect(s.edit?.draft.amount).toBe("99");
    expect(s.edit?.draft.memo).toBe("grit");
    expect(s.expense).toEqual(expense);
    expect(s.chore).toEqual(chore);

    s = reduce(s, { type: "endEdit" });
    expect(s.edit).toBeNull();
    expect(s.expense).toEqual(expense);
    expect(s.chore).toEqual(chore);
  });

  it("ignores an edit patch with no edit open", () => {
    expect(reduce(emptyAddDrafts, { type: "patchEdit", patch: { amount: "1" } })).toBe(emptyAddDrafts);
  });

  it("does not mutate the previous state", () => {
    const s = reduce(emptyAddDrafts, { type: "patchExpense", flockId: "A", patch: { amount: "1" } });
    const frozen = JSON.parse(JSON.stringify(s));
    reduce(s, { type: "patchExpense", flockId: "A", patch: { amount: "2" } });
    reduce(s, { type: "savedExpense", flockId: "A" });
    expect(s).toEqual(frozen);
  });
});
