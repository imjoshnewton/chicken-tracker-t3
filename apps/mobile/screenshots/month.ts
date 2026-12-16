import { demoToday } from "../lib/demo/today";

/**
 * The month shot 4 shows: the most recent complete June before demo mode's "today" (a May 15), so the summary is a
 * full month of fixture logs. `bun screenshots/month.ts` prints it for capture.sh.
 */
export function summaryMonth(now: Date = new Date()): string {
  const year = Number(demoToday(now).slice(0, 4));
  return `${year - 1}-06`;
}

if (import.meta.main) console.log(summaryMonth());
