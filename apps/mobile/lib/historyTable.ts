import type { HistoryEntry, WeekGroup } from "./history";

/**
 * The wide History table's fixed widths (pt): the date, detail, amount and action columns, the gap between columns,
 * and a row's horizontal padding plus its side borders (2 × 20 + 2 × 1).
 */
export const HISTORY_COL = { date: 120, detail: 160, amount: 90, action: 96, button: 44, gap: 12, padding: 42 } as const;

/** The least the entry column (tag pill and title) gets in columns layout. */
export const HISTORY_ENTRY_MIN_WIDTH = 136;

/**
 * Content width (pt) the History table needs for its columns; narrower, or at large text, rows stack. Derived from the
 * column widths so the entry column keeps its minimum whenever a column grows. Four gaps: three inside the entry
 * (date | main | detail | amount) and one before the actions.
 */
export const HISTORY_COLUMNS_MIN_WIDTH =
  HISTORY_COL.padding +
  HISTORY_COL.date +
  HISTORY_ENTRY_MIN_WIDTH +
  HISTORY_COL.detail +
  HISTORY_COL.amount +
  HISTORY_COL.action +
  4 * HISTORY_COL.gap;
export const HISTORY_COLUMNS_MAX_FONT_SCALE = 1.35;

export function historyTableLayout(contentWidth: number, fontScale: number): "columns" | "stacked" {
  return contentWidth >= HISTORY_COLUMNS_MIN_WIDTH && fontScale <= HISTORY_COLUMNS_MAX_FONT_SCALE
    ? "columns"
    : "stacked";
}

/** The wide table's rows: every week's entries in order, without the week sections. */
export function flatHistoryRows(groups: WeekGroup[]): HistoryEntry[] {
  return groups.flatMap((g) => g.entries);
}
