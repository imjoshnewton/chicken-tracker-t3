import {
  groupNotifications as groupSharedNotifications,
  isMonthString,
  markAllRead,
  type DateOnly,
  type NotificationGroup as SharedNotificationGroup,
  type NotificationItem,
  type NotificationRowView as SharedNotificationRowView,
} from "@flocknerd/shared";

export type { NotificationItem } from "@flocknerd/shared";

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

export type NotificationRowView = SharedNotificationRowView<NotificationTarget>;

export type NotificationGroup = SharedNotificationGroup<NotificationTarget>;

/**
 * Today / Earlier by the local calendar day of each UTC timestamp, in server order. An unparseable or future
 * timestamp counts as Today. Empty groups are left out.
 */
export function groupNotifications(items: NotificationItem[], today: DateOnly): NotificationGroup[] {
  return groupSharedNotifications(items, today, notificationTarget);
}

/** Ids with a mark-read request in flight. Shared by Mark read, View and Mark all read so no id is sent twice at once. */
export type IdGuard = { tryBegin(id: string): boolean; end(id: string): void; has(id: string): boolean };

export function createIdGuard(): IdGuard {
  const held = new Set<string>();
  return {
    tryBegin(id) {
      if (held.has(id)) return false;
      held.add(id);
      return true;
    },
    end(id) {
      held.delete(id);
    },
    has(id) {
      return held.has(id);
    },
  };
}

export type MarkAllResult = { done: string[]; failed: string[]; pending: string[] };

/**
 * Mark all read over `ids`, one at a time in order. Each id is claimed in `guard` right before it is sent and
 * released once its request settles; an id something else already holds is not sent and is listed in `pending`.
 * A rejection `isDone` accepts counts as done. Never rejects.
 */
export async function markAllGuarded(
  ids: string[],
  guard: IdGuard,
  send: (id: string) => Promise<unknown>,
  isDone: (e: unknown) => boolean,
): Promise<MarkAllResult> {
  const pending: string[] = [];
  const { failed } = await markAllRead(
    ids,
    async (id) => {
      if (!guard.tryBegin(id)) {
        pending.push(id);
        return;
      }
      try {
        return await send(id);
      } finally {
        guard.end(id);
      }
    },
    isDone,
  );
  const skippedOrFailed = new Set([...pending, ...failed]);
  return { done: ids.filter((id) => !skippedOrFailed.has(id)), failed, pending };
}

/** What Mark all read tells the person: a toast on any failure, else an announcement of its own done count. */
export function markAllMessage(r: MarkAllResult): { toast: string | null; announce: string | null } {
  if (r.failed.length > 0) return { toast: "Couldn't mark every notification read. Try again.", announce: null };
  const n = r.done.length;
  if (n === 0) return { toast: null, announce: null };
  return { toast: null, announce: `${n} ${n === 1 ? "notification" : "notifications"} marked read` };
}
