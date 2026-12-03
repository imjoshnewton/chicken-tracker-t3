import type { HistoryEntry, WeekGroup } from "./history";

/** Content width (pt) the History table needs for its columns; narrower, or at large text, rows stack. */
export const HISTORY_COLUMNS_MIN_WIDTH = 640;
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
