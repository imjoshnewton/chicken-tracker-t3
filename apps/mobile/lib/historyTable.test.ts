import { describe, expect, test } from "bun:test";
import type { DateOnly } from "@flocknerd/shared";

import type { HistoryEntry, WeekGroup } from "./history";
import { flatHistoryRows, historyTableLayout } from "./historyTable";

describe("historyTableLayout", () => {
  test("columns from 640 pt of content at up to 1.35x text", () => {
    expect(historyTableLayout(640, 1)).toBe("columns");
    expect(historyTableLayout(639, 1)).toBe("stacked");
    expect(historyTableLayout(900, 1.35)).toBe("columns");
    expect(historyTableLayout(900, 1.4)).toBe("stacked");
  });
});

const egg = (id: string, date: string): HistoryEntry => ({
  kind: "egg",
  id,
  date: date as DateOnly,
  count: 3,
  breedId: null,
  notes: null,
});

const group = (weekStart: string, entries: HistoryEntry[]): WeekGroup => ({
  weekStart: weekStart as DateOnly,
  title: weekStart,
  eggs: 0,
  spent: 0,
  hasEggs: true,
  hasExpenses: false,
  complete: true,
  entries,
});

describe("flatHistoryRows", () => {
  test("keeps week order and entry order", () => {
    const a = egg("a", "2026-12-02");
    const b = egg("b", "2026-12-01");
    const c = egg("c", "2026-11-24");
    const rows = flatHistoryRows([group("2026-11-30", [a, b]), group("2026-11-23", [c])]);
    expect(rows).toEqual([a, b, c]);
  });

  test("no groups, no rows", () => {
    expect(flatHistoryRows([])).toEqual([]);
  });
});
