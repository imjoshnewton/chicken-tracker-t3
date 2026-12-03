import type { DateOnly } from "@flocknerd/shared";

export type JustLogged = { flockId: string; date: DateOnly; count: number; totalAfter: number };
export type LogStatus = {
  pill: string;
  button: string;
  buttonDisabled: boolean;
  /** The hero's big number: the logged count while "Logged just now" shows, otherwise the draft. */
  heroCount: number;
};

const eggs = (n: number) => `${n} ${n === 1 ? "egg" : "eggs"}`;

export function logStatus(input: {
  flockId: string;
  today: DateOnly;
  todayTotal: number;
  todayHasLogs: boolean;
  count: number;
  justLogged: JustLogged | null;
}): LogStatus {
  const { flockId, today, todayTotal, todayHasLogs, count, justLogged } = input;
  if (
    justLogged &&
    justLogged.flockId === flockId &&
    justLogged.date === today &&
    todayHasLogs &&
    todayTotal >= justLogged.totalAfter
  ) {
    return { pill: "Logged just now", button: `Logged ${eggs(justLogged.count)}`, buttonDisabled: true, heroCount: justLogged.count };
  }
  if (!todayHasLogs) {
    return { pill: "Not logged yet", button: `Log ${eggs(count)}`, buttonDisabled: false, heroCount: count };
  }
  return {
    pill: `${todayTotal} logged today`,
    button: count > 0 ? `Add ${count} more` : "Add more",
    buttonDisabled: count <= 0,
    heroCount: count,
  };
}
