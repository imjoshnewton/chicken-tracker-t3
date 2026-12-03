/** Window width (pt) at which the app switches to the wide sidebar layout. */
export const WIDE_MIN_WIDTH = 780;
export const SIDEBAR_WIDTH = 220;
export const PHONE_COLUMN_MAX = 640;
export const WIDE_COLUMN_MAX = 1080;
export const WIDE_SHEET_MAX = 560;

export function isWide(width: number): boolean {
  return Number.isFinite(width) && width >= WIDE_MIN_WIDTH;
}

export type ColumnFrame = {
  maxWidth: number;
  alignSelf: "center" | "flex-start";
  paddingHorizontal?: number;
  gap?: number;
};

export function columnFrame(
  wide: boolean,
  wideMaxWidth: number = WIDE_COLUMN_MAX,
): ColumnFrame {
  if (!wide) return { maxWidth: PHONE_COLUMN_MAX, alignSelf: "center" };
  return {
    maxWidth: wideMaxWidth,
    alignSelf: "flex-start",
    paddingHorizontal: 32,
    gap: 20,
  };
}

/** Side margin that keeps a bottom sheet at most 560 pt wide and centred on wide windows. */
export function sheetSideInset(width: number): number {
  return isWide(width) ? Math.max(0, (width - WIDE_SHEET_MAX) / 2) : 0;
}
