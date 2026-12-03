import { format } from "date-fns";
import { compareDateOnly, toDateOnly, utcTimestampToDate, type DateOnly } from "../date-only";

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
  link: string;
  action: string;
};

const LOCAL_ORIGIN = "https://local.invalid";
const hostPattern = /^https?:\/\/([^/?#]*)(.*)$/i;
/** A backslash or a control character. */
const unsafeChars = /[\\\u0000-\u001F\u007F]/;

function isFlockNerdHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === "flocknerd.com" || h.endsWith(".flocknerd.com");
}

function staysLocal(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
  try {
    return new URL(path, LOCAL_ORIGIN).origin === LOCAL_ORIGIN;
  } catch {
    return false;
  }
}

/**
 * The same-origin path (path + query, no fragment) a notification's link names, or null when it names none: a
 * relative path, or an `http(s)` URL on flocknerd.com or a subdomain. Backslashes, control characters, other
 * hosts, credentials and anything that resolves to `//…` (dot segments included, encoded or not) are refused.
 */
export function notificationPath(link: string | null | undefined): string | null {
  if (typeof link !== "string") return null;
  let candidate = link.trim();
  if (candidate === "" || unsafeChars.test(candidate)) return null;
  const hosted = hostPattern.exec(candidate);
  if (hosted) {
    const host = hosted[1]!;
    if (host.includes("@") || !isFlockNerdHost(host)) return null;
    candidate = hosted[2]!;
  }
  if (!staysLocal(candidate)) return null;
  let url: URL;
  try {
    url = new URL(candidate, LOCAL_ORIGIN);
  } catch {
    return null;
  }
  const final = url.pathname + url.search;
  return staysLocal(final) ? final : null;
}

export type NotificationRowView<T> = {
  id: string;
  title: string;
  message: string;
  /** The time (Today) or day (Earlier) alone; empty when the timestamp can't be read. */
  when: string;
  meta: string;
  unread: boolean;
  actionLabel: string;
  target: T | null;
  accessibilityLabel: string;
};

export type NotificationGroup<T> = {
  key: "today" | "earlier";
  title: "Today" | "Earlier";
  unreadLabel: string | null;
  rows: NotificationRowView<T>[];
};

/** Ends `text` with a full stop unless it already ends a sentence (the cron's messages do). */
function sentence(text: string): string {
  const t = text.trim();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

function rowView<T>(
  n: NotificationItem,
  instant: Date | null,
  isToday: boolean,
  today: DateOnly,
  targetOf: (link: string) => T | null,
): NotificationRowView<T> {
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
    message: n.message,
    when,
    meta,
    unread,
    actionLabel: n.action?.trim() || "View",
    target: targetOf(n.link),
    accessibilityLabel: label,
  };
}

/**
 * Today / Earlier by the local calendar day of each UTC timestamp, in server order. An unparseable or future
 * timestamp counts as Today. Empty groups are left out. `targetOf` turns each link into the platform's target.
 */
export function groupNotifications<T>(
  items: NotificationItem[],
  today: DateOnly,
  targetOf: (link: string) => T | null,
): NotificationGroup<T>[] {
  const todayRows: NotificationRowView<T>[] = [];
  const earlierRows: NotificationRowView<T>[] = [];
  for (const n of items) {
    const instant = utcTimestampToDate(n.date);
    const isToday = !instant || compareDateOnly(toDateOnly(instant), today) >= 0;
    (isToday ? todayRows : earlierRows).push(rowView(n, instant, isToday, today, targetOf));
  }
  const group = (
    key: "today" | "earlier",
    title: "Today" | "Earlier",
    rows: NotificationRowView<T>[],
  ): NotificationGroup<T> => {
    const unread = rows.filter((r) => r.unread).length;
    return { key, title, unreadLabel: unread > 0 ? `${unread} unread` : null, rows };
  };
  const groups: NotificationGroup<T>[] = [];
  if (todayRows.length) groups.push(group("today", "Today", todayRows));
  if (earlierRows.length) groups.push(group("earlier", "Earlier", earlierRows));
  return groups;
}

/**
 * Marks each id read, one request at a time in order (the next starts once the previous settles). A rejection
 * `isDone` accepts (the notification is already gone) counts as done; any other failure is listed in `failed`.
 * Never rejects.
 */
export async function markAllRead(
  ids: string[],
  send: (id: string) => Promise<unknown>,
  isDone: (e: unknown) => boolean,
): Promise<{ failed: string[] }> {
  const failed: string[] = [];
  for (const id of ids) {
    try {
      await send(id);
    } catch (e) {
      if (!isDone(e)) failed.push(id);
    }
  }
  return { failed };
}
