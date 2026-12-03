import { describe, expect, it } from "bun:test";
import { format } from "date-fns";
import { utcTimestamp } from "@flocknerd/shared";
import {
  createIdGuard,
  groupNotifications,
  markAllGuarded,
  markAllMessage,
  notificationTarget,
  type NotificationItem,
} from "./notifications";

describe("notificationTarget", () => {
  it("opens the month a summary link names", () => {
    expect(notificationTarget("/app/flocks/f1/summary?month=11&year=2026")).toEqual({
      pathname: "/(app)/flocks/[flockId]/summary",
      params: { flockId: "f1", month: "2026-11" },
    });
    expect(notificationTarget("/app/flocks/f1/summary?month=1&year=2027")).toEqual({
      pathname: "/(app)/flocks/[flockId]/summary",
      params: { flockId: "f1", month: "2027-01" },
    });
    expect(notificationTarget("/app/flocks/f1/summary?year=2027&month=02")).toEqual({
      pathname: "/(app)/flocks/[flockId]/summary",
      params: { flockId: "f1", month: "2027-02" },
    });
  });
  it("drops a month that isn't valid", () => {
    const plain = { pathname: "/(app)/flocks/[flockId]/summary", params: { flockId: "f1" } } as const;
    expect(notificationTarget("/app/flocks/f1/summary?month=13&year=2026")).toEqual(plain);
    expect(notificationTarget("/app/flocks/f1/summary?month=11")).toEqual(plain);
    expect(notificationTarget("/app/flocks/f1/summary?month=0&year=2026")).toEqual(plain);
    expect(notificationTarget("/app/flocks/f1/summary?month=x&year=26")).toEqual(plain);
    expect(notificationTarget("/app/flocks/f1/summary")).toEqual(plain);
  });
  it("opens a flock, with or without a trailing slash or the flocknerd host", () => {
    const flock = { pathname: "/(app)/flocks/[flockId]", params: { flockId: "f1" } } as const;
    expect(notificationTarget("/app/flocks/f1")).toEqual(flock);
    expect(notificationTarget("/app/flocks/f1/")).toEqual(flock);
    expect(notificationTarget("https://flocknerd.com/app/flocks/f1")).toEqual(flock);
    expect(notificationTarget("https://www.flocknerd.com/app/flocks/f1")).toEqual(flock);
    expect(notificationTarget("http://flocknerd.com/app/flocks/f1")).toEqual(flock);
  });
  it("maps the tab and settings paths", () => {
    expect(notificationTarget("/app")).toEqual({ pathname: "/(app)/(tabs)" });
    expect(notificationTarget("/app/trends")).toEqual({ pathname: "/(app)/(tabs)/trends" });
    expect(notificationTarget("/app/history")).toEqual({ pathname: "/(app)/(tabs)/history" });
    expect(notificationTarget("/app/logs")).toEqual({ pathname: "/(app)/(tabs)/history" });
    expect(notificationTarget("/app/expenses")).toEqual({ pathname: "/(app)/(tabs)/history" });
    expect(notificationTarget("/app/settings")).toEqual({ pathname: "/(app)/settings" });
  });
  it("is null for other hosts, empty links and unknown paths", () => {
    expect(notificationTarget("https://evil.example/app/flocks/f1")).toBeNull();
    expect(notificationTarget("https://flocknerd.com.evil.example/app/flocks/f1")).toBeNull();
    expect(notificationTarget("https://evilflocknerd.com/app/flocks/f1")).toBeNull();
    expect(notificationTarget("//evil.example/app/flocks/f1")).toBeNull();
    expect(notificationTarget("")).toBeNull();
    expect(notificationTarget("/blog/x")).toBeNull();
    expect(notificationTarget("/app/flocks/")).toBeNull();
    expect(notificationTarget("/app/flocks/f1/edit")).toBeNull();
    expect(notificationTarget("app/flocks/f1")).toBeNull();
  });
});

const today = "2026-12-03";
const at = (y: number, m: number, d: number, h: number, min = 0) => utcTimestamp(new Date(y, m - 1, d, h, min));
const item = (over: Partial<NotificationItem>): NotificationItem => ({
  id: "n",
  title: "Title",
  message: "Message",
  date: at(2026, 12, 3, 12),
  read: false,
  link: "/app/flocks/f1",
  action: "",
  ...over,
});

describe("groupNotifications", () => {
  it("puts today's notifications under Today with the local time", () => {
    const noon = new Date(2026, 11, 3, 12, 0);
    const [group] = groupNotifications([item({ id: "a", date: at(2026, 12, 3, 12) })], today);
    expect(group.key).toBe("today");
    expect(group.title).toBe("Today");
    expect(group.rows[0].meta.startsWith(format(noon, "h:mm a"))).toBe(true);
    expect(group.rows[0].meta).toBe("12:00 PM · Message");
  });
  it("puts earlier days under Earlier with the weekday and date", () => {
    const groups = groupNotifications([item({ id: "a", date: at(2026, 12, 2, 12), read: true })], today);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("earlier");
    expect(groups[0].title).toBe("Earlier");
    expect(groups[0].rows[0].meta).toBe("Wed, Dec 2 · Message");
  });
  it("adds the year for another year", () => {
    const [group] = groupNotifications([item({ date: at(2025, 6, 10, 9) })], today);
    expect(group.rows[0].meta).toBe("Tue, Jun 10, 2025 · Message");
  });
  it("counts unread per group and keeps server order", () => {
    const groups = groupNotifications(
      [
        item({ id: "a", date: at(2026, 12, 3, 9) }),
        item({ id: "b", date: at(2026, 12, 1, 9), read: true }),
        item({ id: "c", date: at(2026, 12, 3, 15) }),
      ],
      today,
    );
    expect(groups.map((g) => g.key)).toEqual(["today", "earlier"]);
    expect(groups[0].rows.map((r) => r.id)).toEqual(["a", "c"]);
    expect(groups[0].unreadLabel).toBe("2 unread");
    expect(groups[1].unreadLabel).toBeNull();
  });
  it("omits an empty group", () => {
    const groups = groupNotifications([item({ id: "a" }), item({ id: "b", read: true })], today);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("today");
    expect(groupNotifications([], today)).toEqual([]);
  });
  it("is null unread label when all are read", () => {
    const [group] = groupNotifications([item({ read: true })], today);
    expect(group.unreadLabel).toBeNull();
  });
  it("counts a future or unparseable date as Today", () => {
    const groups = groupNotifications(
      [item({ id: "f", date: at(2026, 12, 9, 8) }), item({ id: "x", date: "not a date" })],
      today,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].rows.map((r) => r.id)).toEqual(["f", "x"]);
    expect(groups[0].rows[1].meta).toBe("Message");
  });
  it("maps the link and the action label", () => {
    const [group] = groupNotifications(
      [item({ id: "a", link: "/blog/x" }), item({ id: "b", action: "Open summary", link: "/app/trends" })],
      today,
    );
    expect(group.rows[0].target).toBeNull();
    expect(group.rows[0].actionLabel).toBe("View");
    expect(group.rows[1].target).toEqual({ pathname: "/(app)/(tabs)/trends" });
    expect(group.rows[1].actionLabel).toBe("Open summary");
  });
  it("trims the action label and falls back to View when it is blank", () => {
    const [group] = groupNotifications(
      [item({ id: "a", action: "  Open summary \n" }), item({ id: "b", action: "   " })],
      today,
    );
    expect(group.rows[0].actionLabel).toBe("Open summary");
    expect(group.rows[1].actionLabel).toBe("View");
  });
  it("puts unread state in the accessibility label", () => {
    const [group] = groupNotifications([item({ id: "a" }), item({ id: "b", read: true })], today);
    expect(group.rows[0].unread).toBe(true);
    expect(group.rows[0].accessibilityLabel).toBe("Unread. Title. Message. 12:00 PM");
    expect(group.rows[1].unread).toBe(false);
    expect(group.rows[1].accessibilityLabel).toBe("Title. Message. 12:00 PM");
  });
  it("doesn't double the full stop when the title or message already ends a sentence", () => {
    const [group] = groupNotifications(
      [
        item({ id: "a", title: "Summary ready!", message: "Check out your flock stats for November." }),
        item({ id: "b", title: "Due?", message: "Refill feeder" }),
      ],
      today,
    );
    expect(group.rows[0].accessibilityLabel).toBe(
      "Unread. Summary ready! Check out your flock stats for November. 12:00 PM",
    );
    expect(group.rows[1].accessibilityLabel).toBe("Unread. Due? Refill feeder. 12:00 PM");
  });
});

describe("createIdGuard", () => {
  it("claims an id once until it is released", () => {
    const guard = createIdGuard();
    expect(guard.has("a")).toBe(false);
    expect(guard.tryBegin("a")).toBe(true);
    expect(guard.has("a")).toBe(true);
    expect(guard.tryBegin("a")).toBe(false);
    expect(guard.tryBegin("b")).toBe(true);
    guard.end("a");
    expect(guard.has("a")).toBe(false);
    expect(guard.tryBegin("a")).toBe(true);
  });
});

describe("markAllGuarded", () => {
  const DONE = { done: true };
  const isDone = (e: unknown) => e === DONE;
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("skips an id a single mark already holds and reports it pending", async () => {
    const guard = createIdGuard();
    expect(guard.tryBegin("b")).toBe(true);
    const sent: string[] = [];
    const result = await markAllGuarded(
      ["a", "b", "c"],
      guard,
      (id) => {
        sent.push(id);
        return Promise.resolve();
      },
      isDone,
    );
    expect(sent).toEqual(["a", "c"]);
    expect(result).toEqual({ done: ["a", "c"], failed: [], pending: ["b"] });
    // The bulk never releases a claim it didn't make.
    expect(guard.has("b")).toBe(true);
    expect(guard.has("a")).toBe(false);
    expect(guard.has("c")).toBe(false);
  });

  it("holds the id it is sending, so a single mark of it sends nothing; a later id claimed meanwhile is pending", async () => {
    const guard = createIdGuard();
    const sent: string[] = [];
    const settle: Record<string, () => void> = {};
    const send = (id: string) => {
      sent.push(id);
      return new Promise<void>((resolve) => {
        settle[id] = resolve;
      });
    };
    const running = markAllGuarded(["a", "b", "c"], guard, send, isDone);
    await tick();
    expect(sent).toEqual(["a"]);
    expect(guard.has("a")).toBe(true);
    // A single mark of `a` while the bulk is sending it: refused, so it sends nothing.
    expect(guard.tryBegin("a")).toBe(false);
    // A single mark of `c` while the bulk is still on `a`: allowed.
    expect(guard.tryBegin("c")).toBe(true);
    settle.a!();
    await tick();
    expect(guard.has("a")).toBe(false);
    expect(sent).toEqual(["a", "b"]);
    settle.b!();
    const result = await running;
    expect(sent).toEqual(["a", "b"]);
    expect(result).toEqual({ done: ["a", "b"], failed: [], pending: ["c"] });
    expect(guard.has("b")).toBe(false);
    expect(guard.has("c")).toBe(true);
    guard.end("c");
  });

  it("partial failure lists only the failed id; an accepted rejection counts as done; every claim is released", async () => {
    const guard = createIdGuard();
    const result = await markAllGuarded(
      ["a", "b", "c"],
      guard,
      (id) => (id === "b" ? Promise.reject(new Error("x")) : id === "c" ? Promise.reject(DONE) : Promise.resolve()),
      isDone,
    );
    expect(result).toEqual({ done: ["a", "c"], failed: ["b"], pending: [] });
    for (const id of ["a", "b", "c"]) expect(guard.has(id)).toBe(false);
  });

  it("a send that throws synchronously fails that id and releases it", async () => {
    const guard = createIdGuard();
    const result = await markAllGuarded(
      ["a", "b"],
      guard,
      (id) => {
        if (id === "a") throw new Error("sync");
        return Promise.resolve();
      },
      isDone,
    );
    expect(result).toEqual({ done: ["b"], failed: ["a"], pending: [] });
    expect(guard.has("a")).toBe(false);
  });

  it("an empty list sends nothing", async () => {
    let sent = 0;
    const result = await markAllGuarded(
      [],
      createIdGuard(),
      () => {
        sent += 1;
        return Promise.resolve();
      },
      isDone,
    );
    expect(sent).toBe(0);
    expect(result).toEqual({ done: [], failed: [], pending: [] });
  });
});

describe("markAllMessage", () => {
  it("toasts on any failure and announces nothing", () => {
    expect(markAllMessage({ done: ["a"], failed: ["b"], pending: [] })).toEqual({
      toast: "Couldn't mark every notification read. Try again.",
      announce: null,
    });
    expect(markAllMessage({ done: [], failed: ["b"], pending: ["c"] })).toEqual({
      toast: "Couldn't mark every notification read. Try again.",
      announce: null,
    });
  });
  it("announces its own done count, singular and plural", () => {
    expect(markAllMessage({ done: ["a"], failed: [], pending: [] })).toEqual({
      toast: null,
      announce: "1 notification marked read",
    });
    expect(markAllMessage({ done: ["a", "b", "c"], failed: [], pending: [] })).toEqual({
      toast: null,
      announce: "3 notifications marked read",
    });
  });
  it("leaves pending out of the count", () => {
    expect(markAllMessage({ done: ["a"], failed: [], pending: ["b", "c"] })).toEqual({
      toast: null,
      announce: "1 notification marked read",
    });
  });
  it("says nothing when none were done", () => {
    expect(markAllMessage({ done: [], failed: [], pending: [] })).toEqual({ toast: null, announce: null });
    expect(markAllMessage({ done: [], failed: [], pending: ["a"] })).toEqual({ toast: null, announce: null });
  });
});
