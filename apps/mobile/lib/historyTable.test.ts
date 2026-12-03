import { describe, expect, test } from "bun:test";
import type { DateOnly } from "@flocknerd/shared";

import type { HistoryEntry, WeekGroup } from "./history";
import {
  HISTORY_COL,
  HISTORY_COLUMNS_MIN_WIDTH,
  HISTORY_ENTRY_MIN_WIDTH,
  flatHistoryRows,
  historyTableLayout,
} from "./historyTable";

describe("historyTableLayout", () => {
  test("columns from 692 pt of content at up to 1.35x text", () => {
    expect(HISTORY_COLUMNS_MIN_WIDTH).toBe(692);
    expect(historyTableLayout(692, 1)).toBe("columns");
    expect(historyTableLayout(691, 1)).toBe("stacked");
    expect(historyTableLayout(900, 1.35)).toBe("columns");
    expect(historyTableLayout(900, 1.4)).toBe("stacked");
  });

  test("at the breakpoint the entry column keeps its minimum", () => {
    const { date, detail, amount, action, gap, padding } = HISTORY_COL;
    const entry = HISTORY_COLUMNS_MIN_WIDTH - padding - action - gap - (date + detail + amount + 3 * gap);
    expect(entry).toBe(HISTORY_ENTRY_MIN_WIDTH);
    expect(entry).toBeGreaterThanOrEqual(136);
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
