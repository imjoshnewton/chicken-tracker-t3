import { format } from "date-fns";
import { compareDateOnly, isMonthString, toDateOnly, utcTimestampToDate, type DateOnly } from "@flocknerd/shared";

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
  link: string;
  action: string;
};

export type NotificationTarget =
  | { pathname: "/(app)/flocks/[flockId]/summary"; params: { flockId: string; month?: string } }
  | { pathname: "/(app)/flocks/[flockId]"; params: { flockId: string } }
  | { pathname: "/(app)/(tabs)" | "/(app)/(tabs)/trends" | "/(app)/(tabs)/history" | "/(app)/settings" };

const hostPattern = /^https?:\/\/([^/?#]*)(.*)$/i;
const flockPattern = /^\/app\/flocks\/([A-Za-z0-9_-]+)\/?$/;
const summaryPattern = /^\/app\/flocks\/([A-Za-z0-9_-]+)\/summary$/;

const staticTargets: Record<string, NotificationTarget> = {
  "/app": { pathname: "/(app)/(tabs)" },
  "/app/trends": { pathname: "/(app)/(tabs)/trends" },
  "/app/history": { pathname: "/(app)/(tabs)/history" },
  "/app/logs": { pathname: "/(app)/(tabs)/history" },
  "/app/expenses": { pathname: "/(app)/(tabs)/history" },
  "/app/settings": { pathname: "/(app)/settings" },
};

function isFlockNerdHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === "flocknerd.com" || h.endsWith(".flocknerd.com");
}

/** Query parameters by hand (React Native's URLSearchParams lacks `get`). */
function queryParams(query: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of query.split("&")) {
    const [key, value = ""] = pair.split("=");
    if (key && !(key in out)) out[key] = value;
  }
  return out;
}

/** The app route a notification's web link names, or null when it names none (no View button). */
export function notificationTarget(link: string): NotificationTarget | null {
  let rest = (link ?? "").trim();
  const hosted = hostPattern.exec(rest);
  if (hosted) {
    if (!isFlockNerdHost(hosted[1])) return null;
    rest = hosted[2];
  }
  if (!rest.startsWith("/") || rest.startsWith("//")) return null;
  const hashAt = rest.indexOf("#");
  if (hashAt >= 0) rest = rest.slice(0, hashAt);
  const queryAt = rest.indexOf("?");
  const path = queryAt >= 0 ? rest.slice(0, queryAt) : rest;
  const query = queryAt >= 0 ? rest.slice(queryAt + 1) : "";

  const summary = summaryPattern.exec(path);
  if (summary) {
    const flockId = summary[1];
    const { month, year } = queryParams(query);
    if (month && year && /^\d{1,2}$/.test(month) && /^\d{4}$/.test(year)) {
      const m = `${year}-${month.padStart(2, "0")}`;
      if (isMonthString(m)) return { pathname: "/(app)/flocks/[flockId]/summary", params: { flockId, month: m } };
    }
    return { pathname: "/(app)/flocks/[flockId]/summary", params: { flockId } };
  }
  const flock = flockPattern.exec(path);
  if (flock) return { pathname: "/(app)/flocks/[flockId]", params: { flockId: flock[1] } };
  return staticTargets[path] ?? null;
}

export type NotificationRowView = {
  id: string;
  title: string;
  meta: string;
  unread: boolean;
  actionLabel: string;
  target: NotificationTarget | null;
  accessibilityLabel: string;
};

export type NotificationGroup = {
  key: "today" | "earlier";
  title: "Today" | "Earlier";
  unreadLabel: string | null;
  rows: NotificationRowView[];
};

/** Ends `text` with a full stop unless it already ends a sentence (the cron's messages do). */
function sentence(text: string): string {
  const t = text.trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

function rowView(n: NotificationItem, instant: Date | null, isToday: boolean, today: DateOnly): NotificationRowView {
  let when = "";
  if (instant) {
    if (isToday) when = format(instant, "h:mm a");
    else {
      when = format(instant, "EEE, MMM d");
      if (instant.getFullYear() !== Number(today.slice(0, 4))) when += format(instant, ", yyyy");
    }
  }
  const unread = !n.read;
  const meta = when ? `${when} · ${n.message}` : n.message;
  const label = `${unread ? "Unread. " : ""}${sentence(n.title)} ${sentence(n.message)}${when ? ` ${when}` : ""}`;
  return {
    id: n.id,
    title: n.title,
    meta,
    unread,
    actionLabel: n.action?.trim() ? n.action : "View",
    target: notificationTarget(n.link),
    accessibilityLabel: label,
  };
}

/**
 * Today / Earlier by the local calendar day of each UTC timestamp, in server order. An unparseable or future
 * timestamp counts as Today. Empty groups are left out.
 */
export function groupNotifications(items: NotificationItem[], today: DateOnly): NotificationGroup[] {
  const todayRows: NotificationRowView[] = [];
  const earlierRows: NotificationRowView[] = [];
  for (const n of items) {
    const instant = utcTimestampToDate(n.date);
    const isToday = !instant || compareDateOnly(toDateOnly(instant), today) >= 0;
    (isToday ? todayRows : earlierRows).push(rowView(n, instant, isToday, today));
  }
  const group = (key: "today" | "earlier", title: "Today" | "Earlier", rows: NotificationRowView[]): NotificationGroup => {
    const unread = rows.filter((r) => r.unread).length;
    return { key, title, unreadLabel: unread > 0 ? `${unread} unread` : null, rows };
  };
  const groups: NotificationGroup[] = [];
  if (todayRows.length) groups.push(group("today", "Today", todayRows));
  if (earlierRows.length) groups.push(group("earlier", "Earlier", earlierRows));
  return groups;
}
