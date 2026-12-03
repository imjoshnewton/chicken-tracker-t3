import { describe, expect, it } from "bun:test";
import { format } from "date-fns";
import { utcTimestamp } from "@flocknerd/shared";
import { groupNotifications, notificationTarget, type NotificationItem } from "./notifications";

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
