import { expenseCategoryOptions } from "@flocknerd/shared";

function withCommas(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function dollars(amount: number, decimals: 0 | 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const fixed = Math.abs(safe).toFixed(decimals);
  const [int = "0", frac] = fixed.split(".");
  const sign = safe < 0 && Number(fixed) !== 0 ? "-" : "";
  return `${sign}$${withCommas(int)}${frac ? `.${frac}` : ""}`;
}

export function formatMoney(amount: number, opts?: { whole?: boolean }): string {
  if (opts?.whole) return dollars(amount, 0);
  const cents = Math.round((Number.isFinite(amount) ? amount : 0) * 100);
  return dollars(amount, cents % 100 === 0 ? 0 : 2);
}

/** Shown when a value has a real zero denominator (no eggs, no hens). */
export const NO_VALUE = "–";

/** Screen readers say the dash as "en dash"; accessibility labels say "none" instead. */
export function spokenValue(text: string): string {
  return text === NO_VALUE ? "none" : text;
}

export function formatPerDozen(v: number | null): string {
  return v === null ? NO_VALUE : dollars(v, 2);
}

export function formatPerDay(n: number): string {
  return (Number.isFinite(n) ? n : 0).toFixed(1);
}

export function formatTarget(t: number): string {
  return Number.isInteger(t) ? String(t) : t.toFixed(1);
}

export function categoryLabel(value: string): string {
  return expenseCategoryOptions.find(o => o.value === value)?.label ?? value;
}
