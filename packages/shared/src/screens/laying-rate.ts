/**
 * A breed's laying rate is entered as eggs per year (one number or a range, read as its midpoint) and stored as
 * eggs per bird per day.
 */
export const EGGS_PER_YEAR_MAX = 366;

export type EggsPerYearResult =
  | { ok: true; perYear: number; perDay: number }
  | { ok: false; error: "empty" | "invalid" | "range" };

const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const SINGLE = new RegExp(`^${NUMBER}$`);
const RANGE = new RegExp(String.raw`^${NUMBER}\s*(?:-|–|—|to)\s*${NUMBER}$`);

export function parseEggsPerYear(text: string): EggsPerYearResult {
  const t = text.trim();
  if (t === "") return { ok: false, error: "empty" };
  let values: number[];
  const single = SINGLE.exec(t);
  const range = single ? null : RANGE.exec(t);
  if (single) values = [Number(single[1])];
  else if (range) values = [Number(range[1]), Number(range[2])];
  else return { ok: false, error: "invalid" };
  if (values.some((v) => !Number.isFinite(v))) return { ok: false, error: "invalid" };
  if (values.some((v) => v < 0 || v > EGGS_PER_YEAR_MAX)) return { ok: false, error: "range" };
  if (values.length === 2 && values[0]! > values[1]!) return { ok: false, error: "invalid" };
  const perYear = values.length === 2 ? (values[0]! + values[1]!) / 2 : values[0]!;
  return { ok: true, perYear, perDay: perYear / 365 };
}

/** Whole eggs a year for a stored per-day rate (half up; `1e-9` absorbs float error such as `0.7 * 365`). */
export function formatEggsPerYear(perDay: number): string {
  if (!Number.isFinite(perDay)) return "";
  return String(Math.round(perDay * 365 + 1e-9));
}

export function eggsPerYearLabel(perDay: number): string {
  return `≈ ${formatEggsPerYear(perDay)} eggs a year`;
}
