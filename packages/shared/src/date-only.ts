import { format } from "date-fns";

/** A calendar day as `YYYY-MM-DD`, with no time or zone. */
export type DateOnly = string;

const pattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateOnly(value: string): boolean {
  const m = pattern.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The date's local calendar day. */
export function toDateOnly(date: Date): DateOnly {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayDateOnly(now?: Date): DateOnly {
  return toDateOnly(now ?? new Date());
}

/** Local midnight of the given day. */
export function dateOnlyToLocalDate(d: DateOnly): Date {
  const m = pattern.exec(d);
  if (!m) throw new Error(`Invalid date-only value: ${d}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Calendar arithmetic (DST-safe: works on the day fields, not milliseconds). */
export function addDaysDateOnly(d: DateOnly, n: number): DateOnly {
  const date = dateOnlyToLocalDate(d);
  date.setDate(date.getDate() + n);
  return toDateOnly(date);
}

export function formatDateOnly(d: DateOnly, patternStr: string): string {
  return format(dateOnlyToLocalDate(d), patternStr);
}

const timestampPattern = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3})\d*)?$/;

/**
 * `ts` is a Postgres `timestamp` string ("YYYY-MM-DD HH:mm:ss(.SSS)") written in UTC.
 * Returns the local calendar day of that instant, or null when empty/invalid.
 */
export function utcTimestampToDateOnly(ts: string): DateOnly | null {
  const date = utcTimestampToDate(ts);
  return date ? toDateOnly(date) : null;
}

/** The instant a Postgres UTC `timestamp` string names, or null when empty/invalid. */
export function utcTimestampToDate(ts: string): Date | null {
  const m = timestampPattern.exec(ts ?? "");
  if (!m) return null;
  const ms = m[7] ? Number(m[7].padEnd(3, "0")) : 0;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), ms));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** `YYYY-MM-DD HH:mm:ss.SSS` in UTC, the format the server stores timestamps (e.g. `completedAt`) in. */
export function utcTimestamp(now: Date): string {
  return now.toISOString().replace("T", " ").replace("Z", "");
}

function parts(d: DateOnly): [number, number] {
  const date = dateOnlyToLocalDate(d);
  return [date.getFullYear(), date.getMonth() + 1];
}

export function firstOfMonthDateOnly(d: DateOnly): DateOnly {
  const [y, m] = parts(d);
  return `${pad(y, 4)}-${pad(m)}-01`;
}

export function firstOfNextMonthDateOnly(d: DateOnly): DateOnly {
  const [y, m] = parts(d);
  return m === 12 ? `${pad(y + 1, 4)}-01-01` : `${pad(y, 4)}-${pad(m + 1)}-01`;
}

/** The Monday on or before `d`. */
export function startOfWeekDateOnly(d: DateOnly): DateOnly {
  const day = dateOnlyToLocalDate(d).getDay(); // 0 = Sunday
  return addDaysDateOnly(d, -((day + 6) % 7));
}

/** Calendar order (YYYY-MM-DD sorts as a string). */
export function compareDateOnly(a: DateOnly, b: DateOnly): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** A calendar month as `YYYY-MM`. */
export type MonthString = string;

const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMonthString(v: string): boolean {
  return monthPattern.test(v);
}

function monthParts(m: MonthString): [number, number] {
  const match = monthPattern.exec(m);
  if (!match) throw new Error(`Invalid month value: ${m}`);
  return [Number(match[1]), Number(match[2])];
}

export function monthOfDateOnly(d: DateOnly): MonthString {
  const [y, mo] = parts(d);
  return `${pad(y, 4)}-${pad(mo)}`;
}

export function monthStartDateOnly(m: MonthString): DateOnly {
  monthParts(m);
  return `${m}-01`;
}

export function addMonthsToMonth(m: MonthString, n: number): MonthString {
  const [y, mo] = monthParts(m);
  const index = y * 12 + (mo - 1) + n;
  const year = Math.floor(index / 12);
  return `${pad(year, 4)}-${pad(index - year * 12 + 1)}`;
}

export function daysInMonthOf(m: MonthString): number {
  const [y, mo] = monthParts(m);
  return new Date(y, mo, 0).getDate();
}
