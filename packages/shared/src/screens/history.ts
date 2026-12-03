import {
  addDaysDateOnly,
  compareDateOnly,
  firstOfMonthDateOnly,
  firstOfNextMonthDateOnly,
  formatDateOnly,
  startOfWeekDateOnly,
  type DateOnly,
} from "../date-only";
import { perDozen } from "../stats";
import { categoryLabel, formatMoney, formatPerDozen } from "./money";
import type { BreedInfo } from "./trends";

export type HistoryEgg = { id: string; date: DateOnly; count: number; breedId: string | null; notes: string | null };
export type HistoryExpense = { id: string; date: DateOnly; amount: number; category: string; memo: string | null };
export type HistoryEntry = ({ kind: "egg" } & HistoryEgg) | ({ kind: "expense" } & HistoryExpense);

export function entryKey(e: HistoryEntry): string {
  return `${e.kind}:${e.id}`;
}

const rank = (e: HistoryEntry) => (e.kind === "egg" ? 0 : 1);

/** Display order: date desc, eggs before expenses on a day, then id desc (the server's page order). */
export function compareEntries(a: HistoryEntry, b: HistoryEntry): number {
  const byDate = compareDateOnly(b.date, a.date);
  if (byDate !== 0) return byDate;
  const byKind = rank(a) - rank(b);
  if (byKind !== 0) return byKind;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

export type HistoryFilter = "all" | "eggs" | "expenses";
export type Source<T> = { items: T[]; exhausted: boolean };

type SourceName = "eggs" | "expenses";

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/**
 * Merges two independently paged, date-desc feeds. A row shows only once every
 * source that may still hold earlier-sorting rows has loaded past it, so no row
 * can later appear above one already shown.
 */
export function mergeHistory(
  eggs: Source<HistoryEgg>,
  expenses: Source<HistoryExpense>,
  filter: HistoryFilter,
): { shown: HistoryEntry[]; needs: SourceName | null; coveredThrough: DateOnly | null } {
  const parts: { name: SourceName; rows: HistoryEntry[]; exhausted: boolean }[] = [];
  if (filter !== "expenses") {
    parts.push({ name: "eggs", rows: uniqueById(eggs.items).map(e => ({ kind: "egg" as const, ...e })), exhausted: eggs.exhausted });
  }
  if (filter !== "eggs") {
    parts.push({
      name: "expenses",
      rows: uniqueById(expenses.items).map(x => ({ kind: "expense" as const, ...x })),
      exhausted: expenses.exhausted,
    });
  }

  // Each source not yet exhausted, with its last loaded row in display order (null when none loaded).
  const open = parts
    .filter(p => !p.exhausted)
    .map(p => ({ name: p.name, last: p.rows.reduce<HistoryEntry | null>((m, r) => (m === null || compareEntries(r, m) > 0 ? r : m), null) }));

  let coveredThrough: DateOnly | null = null;
  for (const { last } of open) {
    if (last && (coveredThrough === null || compareDateOnly(last.date, coveredThrough) > 0)) coveredThrough = last.date;
  }

  const empty = open.find(p => p.last === null);
  if (empty) return { shown: [], needs: empty.name, coveredThrough };

  let limit: HistoryEntry | null = null;
  let needs: SourceName | null = null;
  for (const { name, last } of open) {
    if (limit === null || compareEntries(last!, limit) < 0) {
      limit = last;
      needs = name;
    }
  }

  const all = parts.flatMap(p => p.rows).sort(compareEntries);
  const shown = limit === null ? all : all.filter(r => compareEntries(r, limit) <= 0);
  return { shown, needs, coveredThrough };
}

export type WeekGroup = {
  weekStart: DateOnly;
  title: string;
  eggs: number;
  spent: number;
  hasEggs: boolean;
  hasExpenses: boolean;
  complete: boolean;
  entries: HistoryEntry[];
};

function weekTitle(weekStart: DateOnly, today: DateOnly): string {
  const thisWeek = startOfWeekDateOnly(today);
  if (weekStart === thisWeek) return "This week";
  if (weekStart === addDaysDateOnly(thisWeek, -7)) return "Last week";
  const end = addDaysDateOnly(weekStart, 6);
  const year = formatDateOnly(today, "yyyy");
  const startYear = formatDateOnly(weekStart, "yyyy");
  const endYear = formatDateOnly(end, "yyyy");
  const sameMonth = formatDateOnly(weekStart, "yyyy-MM") === formatDateOnly(end, "yyyy-MM");
  const endText = sameMonth ? formatDateOnly(end, "d") : formatDateOnly(end, "MMM d");
  if (startYear === endYear) {
    return `${formatDateOnly(weekStart, "MMM d")} – ${endText}${startYear === year ? "" : `, ${startYear}`}`;
  }
  return `${formatDateOnly(weekStart, "MMM d, yyyy")} – ${endText}${endYear === year ? "" : `, ${endYear}`}`;
}

/** Groups date-desc rows into Monday-start weeks. A week is complete once nothing earlier in it can still load. */
export function groupByWeek(shown: HistoryEntry[], today: DateOnly, coveredThrough: DateOnly | null): WeekGroup[] {
  const groups: WeekGroup[] = [];
  for (const e of shown) {
    const weekStart = startOfWeekDateOnly(e.date);
    let g = groups.at(-1);
    if (!g || g.weekStart !== weekStart) {
      g = {
        weekStart,
        title: weekTitle(weekStart, today),
        eggs: 0,
        spent: 0,
        hasEggs: false,
        hasExpenses: false,
        complete: coveredThrough === null || compareDateOnly(coveredThrough, weekStart) < 0,
        entries: [],
      };
      groups.push(g);
    }
    if (e.kind === "egg") {
      g.eggs += e.count;
      g.hasEggs = true;
    } else {
      g.spent += e.amount;
      g.hasExpenses = true;
    }
    g.entries.push(e);
  }
  return groups;
}

export function weekSummary(g: WeekGroup): string | null {
  if (!g.complete) return null;
  const parts: string[] = [];
  if (g.hasEggs) parts.push(`${g.eggs} ${g.eggs === 1 ? "egg" : "eggs"}`);
  if (g.hasExpenses) parts.push(`${formatMoney(g.spent, { whole: true })} spent`);
  return parts.join(" · ");
}

export type HistoryRowView = {
  key: string;
  title: string;
  meta: string;
  value: string;
  tone: "egg" | "expense";
  accessibilityLabel: string;
  deleteTitle: string;
  deleteMessage: string;
};

export function historyRowView(e: HistoryEntry, breeds: BreedInfo[]): HistoryRowView {
  const day = formatDateOnly(e.date, "EEE, MMM d");
  const spoken = formatDateOnly(e.date, "EEEE, MMMM d");
  if (e.kind === "egg") {
    const breed = e.breedId === null ? undefined : breeds.find(b => b.id === e.breedId)?.label;
    const title = "Eggs collected";
    const value = String(e.count);
    return {
      key: entryKey(e),
      title,
      meta: breed ? `${day} · ${breed}` : day,
      value,
      tone: "egg",
      accessibilityLabel: [title, value, spoken, breed].filter(Boolean).join(", "),
      deleteTitle: "Delete Log",
      deleteMessage: `Delete ${e.count} egg log from ${formatDateOnly(e.date, "MMM d")}?`,
    };
  }
  const category = categoryLabel(e.category);
  const memo = e.memo?.trim();
  const title = memo ? memo : category;
  const value = formatMoney(e.amount);
  return {
    key: entryKey(e),
    title,
    meta: `${day} · ${category}`,
    value,
    tone: "expense",
    accessibilityLabel: `${title}, ${value}, ${spoken}`,
    deleteTitle: "Delete Expense",
    deleteMessage: `Delete ${value} expense?`,
  };
}

/** Today's calendar month as `[first of month, first of next month)`. */
export function monthStrip(today: DateOnly): { from: DateOnly; to: DateOnly; label: string } {
  const from = firstOfMonthDateOnly(today);
  return { from, to: firstOfNextMonthDateOnly(today), label: formatDateOnly(from, "MMMM") };
}

export type MonthStripValues = {
  eggs: number | null;
  spent: number | null;
  perDozen: number | null;
  loading: boolean;
  accessibilityLabel: string;
};

const finite = (n: number) => (Number.isFinite(n) ? n : 0);

/** The month strip's numbers from the month's daily totals and expenses by category; nothing until both have loaded. */
export function monthStripValues<T extends { total: number }, X extends { total: number }>(
  label: string,
  totals: readonly T[] | undefined,
  expenses: readonly X[] | undefined,
): MonthStripValues {
  if (!totals || !expenses) {
    return { eggs: null, spent: null, perDozen: null, loading: true, accessibilityLabel: `${label}: loading` };
  }
  const eggs = totals.reduce((sum, r) => sum + finite(r.total), 0);
  const spent = expenses.reduce((sum, r) => sum + finite(r.total), 0);
  const dozen = perDozen(spent, eggs);
  const dozenText = dozen === null ? "no cost per dozen" : `${formatPerDozen(dozen)} per dozen`;
  return {
    eggs,
    spent,
    perDozen: dozen,
    loading: false,
    accessibilityLabel: `${label}: ${eggs} ${eggs === 1 ? "egg" : "eggs"}, ${formatMoney(spent, { whole: true })} spent, ${dozenText}`,
  };
}
