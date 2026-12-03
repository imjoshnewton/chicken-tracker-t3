import { describe, expect, test } from "bun:test";
import { utcTimestamp, utcTimestampToDate } from "../date-only";
import { RECURRENCE_CHOICES } from "../recurrence";
import {
  choreFormFromTask,
  choreSubmission,
  choreUpdateInput,
  newChoreForm,
  type ChoreFormState,
  type EditableTask,
} from "./chore-form";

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

describe("DST days at 07:00", () => {
  const zone = process.env.TZ;
  const cases: { day: string; iso: string }[] =
    zone === "America/Los_Angeles"
      ? [
          { day: "2026-03-08", iso: "2026-03-08T14:00:00.000Z" },
          { day: "2026-11-01", iso: "2026-11-01T15:00:00.000Z" },
        ]
      : zone === "Pacific/Auckland"
        ? [
            { day: "2026-04-05", iso: "2026-04-04T19:00:00.000Z" },
            { day: "2026-09-27", iso: "2026-09-26T18:00:00.000Z" },
          ]
        : [];

  test("TZ is one of the two zones under test", () => {
    expect(cases.length).toBe(2);
  });

  for (const { day, iso } of cases) {
    test(`${day} 07:00 submits ${iso} and reads back the same day and time`, () => {
      const r = choreSubmission({ title: "x", recurrence: "", dueDay: day, dueTime: "07:00", note: "" });
      if (!r.ok) throw new Error("expected ok");
      expect(r.input.dueDate.toISOString()).toBe(iso);
      const form = choreFormFromTask({
        id: "t1",
        title: "x",
        description: "",
        dueDate: utcTimestamp(new Date(iso)),
        recurrence: "",
        status: "Incomplete",
        completed: false,
      });
      expect(form.dueDay).toBe(day);
      expect(form.dueTime).toBe("07:00");
    });
  }
});

describe("title limit", () => {
  const base: ChoreFormState = { title: "x", recurrence: "", dueDay: "2026-12-04", dueTime: "07:00", note: "" };
  test("255 characters is ok, 256 is not", () => {
    expect(choreSubmission({ ...base, title: "a".repeat(255) }).ok).toBe(true);
    expect(choreSubmission({ ...base, title: "a".repeat(256) })).toEqual({ ok: false, error: "title" });
  });
});
