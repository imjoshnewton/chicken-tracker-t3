import { todayDateOnly, type DateOnly } from "@flocknerd/shared";

/**
 * Demo mode's "today": the most recent May 15 on or before `now`'s local date. Pinned to a spring day so the sample
 * flock reads healthy whenever the screenshots are captured (a December day sits at the winter laying floor).
 */
export function demoToday(now: Date = new Date()): DateOnly {
  const real = todayDateOnly(now);
  const year = Number(real.slice(0, 4));
  const spring = `${year}-05-15`;
  return real >= spring ? spring : `${year - 1}-05-15`;
}
