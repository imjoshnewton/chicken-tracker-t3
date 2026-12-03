import { describe, expect, test } from "bun:test";
import { NO_VALUE, utcTimestamp, type FlockBreed } from "@flocknerd/shared";
import { choreSchedule, flockAbout, flockBreedTable, summaryHref } from "./flock";

const breed = (b: Partial<FlockBreed> & { id: string }): FlockBreed => ({
  name: null,
  breed: "",
  description: null,
  count: 0,
  averageProduction: 0,
  imageUrl: null,
  deleted: false,
  ...b,
});

const breeds: FlockBreed[] = [
  breed({ id: "r", name: null, breed: "Rhode Island Red", count: 6 }),
  breed({ id: "b", name: "Barred Rock", breed: "x", count: 5 }),
  breed({ id: "e", breed: "Easter Egger", count: 4, deleted: true }),
  breed({ id: "z", breed: "Silkie", count: 0 }),
];
const rates = [
  { breedId: "r", total: 102 },
  { breedId: "b", total: 84 },
  { breedId: null, total: 9 },
];

describe("flockBreedTable", () => {
  test("live breeds in order with eggs a day and lay rate over the window", () => {
    const rows = flockBreedTable(breeds, rates, 30);
    expect(rows.map((r) => r.id)).toEqual(["r", "b", "z"]);
    const [r, b, z] = rows;
    expect(r).toMatchObject({
      label: "Rhode Island Red",
      hens: "6",
      perDay: "3.4",
      layRate: "57%",
      tone: "warm",
      initials: "RR",
      editLabel: "Edit Rhode Island Red",
    });
    expect(r!.breed.id).toBe("r");
    expect(b).toMatchObject({ label: "Barred Rock", hens: "5", perDay: "2.8", layRate: "56%", tone: "primary" });
    expect(z).toMatchObject({ hens: "0", perDay: "0.0", layRate: NO_VALUE, tone: "action" });
  });

  test("rates not available: every eggs a day and lay rate is NO_VALUE", () => {
    const rows = flockBreedTable(breeds, null, 30);
    expect(rows.map((r) => [r.perDay, r.layRate])).toEqual([
      [NO_VALUE, NO_VALUE],
      [NO_VALUE, NO_VALUE],
      [NO_VALUE, NO_VALUE],
    ]);
    expect(rows[0]!.hens).toBe("6");
  });

  test("a photo shows only when displayable", () => {
    const rows = flockBreedTable(
      [breed({ id: "p", breed: "P", imageUrl: "https://firebasestorage.googleapis.com/x.jpg" }), breed({ id: "q", breed: "Q", imageUrl: "file:///x.jpg" })],
      null,
      30,
    );
    expect(rows.map((r) => r.imageUrl)).toEqual(["https://firebasestorage.googleapis.com/x.jpg", null]);
  });
});

describe("choreSchedule", () => {
  const now = new Date(2026, 11, 3, 9, 0);
  const task = (id: string, due: Date | null, extra: Partial<{ recurrence: string | null; completed: boolean }> = {}) => ({
    id,
    title: `Chore ${id}`,
    recurrence: "daily" as string | null,
    completed: false,
    dueDate: due ? utcTimestamp(due) : null,
    ...extra,
  });
  const tasks = [
    task("today", new Date(2026, 11, 3, 17, 0)),
    task("tomorrow", new Date(2026, 11, 4, 7, 0)),
    task("later", new Date(2026, 11, 5, 7, 0)),
    task("nextYear", new Date(2027, 0, 9, 7, 0)),
    task("overdue", new Date(2026, 10, 30, 7, 0)),
    task("none", null),
    task("done", new Date(2026, 11, 3, 8, 0), { completed: true }),
    task("never", new Date(2026, 11, 3, 8, 0), { recurrence: "never" }),
  ];

  test("recurring, open chores in due order with their next time", () => {
    const rows = choreSchedule(tasks, now);
    expect(rows.map((r) => [r.id, r.next, r.overdue])).toEqual([
      ["overdue", "Overdue since Mon, Nov 30", true],
      ["today", "Next: today, 5:00 PM", false],
      ["tomorrow", "Next: tomorrow, 7:00 AM", false],
      ["later", "Next: Sat, Dec 5", false],
      ["nextYear", "Next: Sat, Jan 9, 2027", false],
      ["none", "No due date", false],
    ]);
    expect(rows[0]).toMatchObject({ title: "Chore overdue", recurrence: "Daily" });
  });

  test("an unparseable due date reads as no due date", () => {
    const rows = choreSchedule([{ ...task("bad", null), dueDate: "soon" }], now);
    expect(rows[0]).toMatchObject({ next: "No due date", overdue: false });
  });
});

describe("summaryHref", () => {
  test("the cron's month and year params", () => {
    expect(summaryHref("f1", "2026-03")).toBe("/app/flocks/f1/summary?month=03&year=2026");
  });
});

describe("flockAbout", () => {
  test("blank description is null; known type uses its label", () => {
    expect(flockAbout({ description: "  ", type: "ducks" })).toEqual({ description: null, typeLabel: "Ducks" });
  });
  test("description trimmed", () => {
    expect(flockAbout({ description: "  Backyard hens ", type: null }).description).toBe("Backyard hens");
  });
  test("an unknown type is capitalised", () => {
    expect(flockAbout({ description: null, type: "geese" }).typeLabel).toBe("Geese");
  });
  test("no type is null", () => {
    expect(flockAbout({ description: null, type: null }).typeLabel).toBeNull();
    expect(flockAbout({ description: null, type: "" }).typeLabel).toBeNull();
  });
});
