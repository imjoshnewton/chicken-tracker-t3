import { describe, expect, test } from "bun:test";
import { NO_VALUE, formatMoney, formatPerDozen, type BreedInfo, type HistoryEntry } from "@flocknerd/shared";
import { historyEmptyMessage, historyTableRow, monthStripCells } from "./history";

const breeds: BreedInfo[] = [{ id: "b1", label: "Orpington", count: 4, averageProduction: 5, deleted: false }];

const egg = (over: Partial<Extract<HistoryEntry, { kind: "egg" }>> = {}): HistoryEntry => ({
  kind: "egg",
  id: "e1",
  date: "2026-11-30",
  count: 8,
  breedId: null,
  notes: null,
  ...over,
});

describe("historyTableRow", () => {
  test("an egg log with notes and an unknown breed", () => {
    const row = historyTableRow(egg({ notes: " 2 from the new girls ", breedId: "gone" }), breeds);
    expect(row.key).toBe("egg:e1");
    expect(row.title).toBe("2 from the new girls");
    expect(row.detail).toBe("All breeds");
    expect(row.amount).toBe("8");
    expect(row.tag).toBe("Eggs");
    expect(row.tone).toBe("egg");
    expect(row.date).toBe("Mon, Nov 30");
    expect(row.spokenDate).toBe("Monday, November 30");
    expect(row.actionsLabel).toBe("More actions for 2 from the new girls, Monday, November 30");
    expect(row.deleteTitle).toBe("Delete Log");
    expect(row.deleteMessage).toBe("Delete 8 egg log from Nov 30?");
  });

  test("an egg log without notes, with a known breed", () => {
    const row = historyTableRow(egg({ breedId: "b1" }), breeds);
    expect(row.title).toBe("Eggs collected");
    expect(row.detail).toBe("Orpington");
  });

  test("blank notes read as no notes", () => {
    expect(historyTableRow(egg({ notes: "   " }), breeds).title).toBe("Eggs collected");
  });

  test("an expense without a memo uses the category label", () => {
    const row = historyTableRow(
      { kind: "expense", id: "x1", date: "2026-11-30", amount: 29, category: "suplements", memo: "" },
      breeds,
    );
    expect(row.key).toBe("expense:x1");
    expect(row.title).toBe("Supplements");
    expect(row.detail).toBe("Supplements");
    expect(row.amount).toBe(formatMoney(29));
    expect(row.tag).toBe("Expense");
    expect(row.tone).toBe("expense");
    expect(row.deleteTitle).toBe("Delete Expense");
  });

  test("an expense memo is trimmed", () => {
    const row = historyTableRow(
      { kind: "expense", id: "x2", date: "2026-11-30", amount: 12.5, category: "feed", memo: " Layer pellets " },
      breeds,
    );
    expect(row.title).toBe("Layer pellets");
    expect(row.amount).toBe("$12.50");
  });
});

describe("monthStripCells", () => {
  test("the month's eggs, spending, cost per dozen and days logged", () => {
    const cells = monthStripCells(
      "2026-12-03",
      [
        { date: "2026-12-01", total: 8 },
        { date: "2026-12-02", total: 0 },
        { date: "2026-12-03", total: 9 },
      ],
      [{ total: 29 }, { total: 13 }],
    );
    expect(cells.map((c) => [c.label, c.value])).toEqual([
      ["December", "17 eggs"],
      ["Spent", "$42"],
      ["Per dozen", formatPerDozen(42 / (17 / 12))],
      ["Days logged", "3 of 3"],
    ]);
    expect(cells[2]!.tone).toBe("action");
    expect(cells.filter((c) => c.tone).length).toBe(1);
  });

  test("a date logged twice counts once", () => {
    const cells = monthStripCells(
      "2026-12-10",
      [
        { date: "2026-12-01", total: 2 },
        { date: "2026-12-01", total: 3 },
      ],
      [],
    );
    expect(cells[3]!.value).toBe("1 of 10");
  });

  test("nothing until both lists are defined", () => {
    const totals = [{ date: "2026-12-01" as const, total: 8 }];
    for (const cells of [
      monthStripCells("2026-12-03", totals, undefined),
      monthStripCells("2026-12-03", undefined, [{ total: 1 }]),
    ]) {
      expect(cells.map((c) => c.label)).toEqual(["December", "Spent", "Per dozen", "Days logged"]);
      expect(cells.map((c) => c.value)).toEqual([NO_VALUE, NO_VALUE, NO_VALUE, NO_VALUE]);
    }
  });
});

describe("historyEmptyMessage", () => {
  test("one message per filter", () => {
    expect(historyEmptyMessage("all")).toBe("Nothing logged yet.");
    expect(historyEmptyMessage("eggs")).toBe("No egg logs yet.");
    expect(historyEmptyMessage("expenses")).toBe("No expenses yet.");
  });
});
