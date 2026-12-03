/** Content width (pt) the Flock page's Breeds table and chores card need for columns; narrower, or at large text, they stack. */
export const FLOCK_TABLE_MIN_WIDTH = 560;
export const FLOCK_TABLE_MAX_FONT_SCALE = 1.35;

export function flockTableLayout(contentWidth: number, fontScale: number): "columns" | "stacked" {
  return contentWidth >= FLOCK_TABLE_MIN_WIDTH && fontScale <= FLOCK_TABLE_MAX_FONT_SCALE ? "columns" : "stacked";
}
