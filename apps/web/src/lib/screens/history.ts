import {
  NO_VALUE,
  categoryLabel,
  formatDateOnly,
  formatMoney,
  formatPerDozen,
  historyRowView,
  monthStrip,
  monthStripValues,
  type BreedInfo,
  type DateOnly,
  type HistoryEntry,
  type HistoryFilter,
} from "@flocknerd/shared";

export type HistoryTableRow = {
  key: string;
  date: string;
  spokenDate: string;
  tag: "Eggs" | "Expense";
  title: string;
  detail: string;
  amount: string;
  tone: "egg" | "expense";
  actionsLabel: string;
  deleteTitle: string;
  deleteMessage: string;
};

/** One History table row: date, a tagged title, breed or category, and the amount. */
export function historyTableRow(e: HistoryEntry, breeds: BreedInfo[]): HistoryTableRow {
  const view = historyRowView(e, breeds);
  const date = formatDateOnly(e.date, "EEE, MMM d");
  const spokenDate = formatDateOnly(e.date, "EEEE, MMMM d");
  let title: string;
  let detail: string;
  let amount: string;
  if (e.kind === "egg") {
    const notes = e.notes?.trim();
    title = notes ? notes : "Eggs collected";
    detail = (e.breedId === null ? undefined : breeds.find((b) => b.id === e.breedId)?.label) ?? "All breeds";
    amount = String(e.count);
  } else {
    const category = categoryLabel(e.category);
    const memo = e.memo?.trim();
    title = memo ? memo : category;
    detail = category;
    amount = formatMoney(e.amount);
  }
  return {
    key: view.key,
    date,
    spokenDate,
    tag: e.kind === "egg" ? "Eggs" : "Expense",
    title,
    detail,
    amount,
    tone: view.tone,
    actionsLabel: `More actions for ${title}, ${spokenDate}`,
    deleteTitle: view.deleteTitle,
    deleteMessage: view.deleteMessage,
  };
}

/** The empty table's line for the filter shown. */
export function historyEmptyMessage(filter: HistoryFilter): string {
  switch (filter) {
    case "eggs":
      return "No egg logs yet.";
    case "expenses":
      return "No expenses yet.";
    default:
      return "Nothing logged yet.";
  }
}

export type MonthStripCell = { label: string; value: string; tone?: "action" };

/**
 * The four month strip cells for today's month: eggs, spent, cost per dozen and days logged. A day counts as
 * logged when it has any log, even one of 0 eggs. Every value is `NO_VALUE` until both lists have loaded.
 */
export function monthStripCells(
  today: DateOnly,
  totals: readonly { date: DateOnly; total: number }[] | undefined,
  expenses: readonly { total: number }[] | undefined,
): MonthStripCell[] {
  const month = monthStrip(today);
  const v = monthStripValues(month.label, totals, expenses);
  const ready = totals !== undefined && expenses !== undefined && v.eggs !== null && v.spent !== null;
  const days = ready ? new Set(totals.map((r) => r.date)).size : 0;
  const ofMonth = Number(formatDateOnly(today, "d"));
  return [
    { label: month.label, value: ready ? `${v.eggs} ${v.eggs === 1 ? "egg" : "eggs"}` : NO_VALUE },
    { label: "Spent", value: ready ? formatMoney(v.spent!, { whole: true }) : NO_VALUE },
    { label: "Per dozen", value: ready ? formatPerDozen(v.perDozen) : NO_VALUE, tone: "action" },
    { label: "Days logged", value: ready ? `${days} of ${ofMonth}` : NO_VALUE },
  ];
}
