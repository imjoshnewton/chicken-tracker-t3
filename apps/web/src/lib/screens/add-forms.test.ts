import { describe, expect, test } from "bun:test";
import { RECURRENCE_CHOICES, utcTimestamp, utcTimestampToDate } from "@flocknerd/shared";
import {
  choreFormFromTask,
  choreSubmission,
  choreUpdateInput,
  emptyExpenseForm,
  expenseSubmission,
  newChoreForm,
  type ChoreFormState,
  type EditableTask,
} from "./add-forms";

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

describe("newChoreForm", () => {
  test("late evening: due tomorrow at 7:00, never repeats", () => {
    expect(newChoreForm(new Date(2026, 11, 3, 22, 0))).toEqual({
      title: "",
      recurrence: "",
      dueDay: "2026-12-04",
      dueTime: "07:00",
      note: "",
    });
  });

  test("New Year's Eve rolls into the next year", () => {
    expect(newChoreForm(new Date(2026, 11, 31, 9, 0)).dueDay).toBe("2027-01-01");
  });
});

describe("choreSubmission", () => {
  const base: ChoreFormState = { title: "  Refill  ", recurrence: "", dueDay: "2026-12-04", dueTime: "07:00", note: "" };

  test("trims the title and builds the local due instant", () => {
    const r = choreSubmission(base);
    if (!r.ok) throw new Error("expected ok");
    expect(r.input.title).toBe("Refill");
    expect(r.input.description).toBe("");
    const d = r.input.dueDate;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([
      2026, 11, 4, 7, 0, 0,
    ]);
  });

  test("an empty title is rejected", () => {
    expect(choreSubmission({ ...base, title: "   " })).toEqual({ ok: false, error: "title" });
  });

  test("a title over 255 characters is rejected", () => {
    expect(choreSubmission({ ...base, title: "a".repeat(256) })).toEqual({ ok: false, error: "title" });
  });

  test("a 256-character note is rejected, 255 is fine", () => {
    expect(choreSubmission({ ...base, note: "n".repeat(256) })).toEqual({ ok: false, error: "note" });
    expect(choreSubmission({ ...base, note: "n".repeat(255) }).ok).toBe(true);
  });

  test("an unreadable time or day is rejected", () => {
    expect(choreSubmission({ ...base, dueTime: "25:99" })).toEqual({ ok: false, error: "due" });
    expect(choreSubmission({ ...base, dueTime: "" })).toEqual({ ok: false, error: "due" });
    expect(choreSubmission({ ...base, dueDay: "" })).toEqual({ ok: false, error: "due" });
  });

  test("the Never chip submits an empty recurrence", () => {
    const never = RECURRENCE_CHOICES.find((c) => c.label === "Never")!;
    const r = choreSubmission({ ...base, recurrence: never.value });
    expect(r.ok && r.input.recurrence).toBe("");
  });

  test("a note is trimmed into the description", () => {
    const r = choreSubmission({ ...base, note: "  top shelf " });
    expect(r.ok && r.input.description).toBe("top shelf");
  });
});

describe("editing a chore", () => {
  const task: EditableTask = {
    id: "t1",
    title: "Refill feeder",
    description: "top shelf",
    dueDate: utcTimestamp(new Date(2026, 11, 4, 7, 0)),
    recurrence: "never",
    status: "Complete",
    completed: true,
  };

  test("the form shows the stored instant's local day and time", () => {
    expect(choreFormFromTask(task)).toEqual({
      title: "Refill feeder",
      recurrence: "",
      dueDay: "2026-12-04",
      dueTime: "07:00",
      note: "top shelf",
    });
  });

  test("a title-only edit keeps completion, status and the due instant", () => {
    const r = choreSubmission({ ...choreFormFromTask(task), title: "Refill both feeders" });
    if (!r.ok) throw new Error("expected ok");
    const input = choreUpdateInput(task, r.input);
    expect(input.id).toBe("t1");
    expect(input.title).toBe("Refill both feeders");
    expect(input.completed).toBe(true);
    expect(input.status).toBe("Complete");
    expect(input.recurrence).toBe("");
    const stored = utcTimestampToDate(task.dueDate)!;
    expect(Math.floor(input.dueDate.getTime() / 60000)).toBe(Math.floor(stored.getTime() / 60000));
  });

  test("a null completed is sent as false", () => {
    const r = choreSubmission(choreFormFromTask({ ...task, completed: null, status: "Incomplete" }));
    if (!r.ok) throw new Error("expected ok");
    expect(choreUpdateInput({ ...task, completed: null }, r.input).completed).toBe(false);
  });
});
