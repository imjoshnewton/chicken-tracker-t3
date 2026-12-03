import { describe, expect, it, test } from "bun:test";
import { utcTimestamp } from "../date-only";
import { groupNotifications, markAllRead, notificationPath, type NotificationItem } from "./notifications";

describe("notificationPath", () => {
  it("keeps a local path with its query", () => {
    expect(notificationPath("/app/flocks/f1/summary?month=11&year=2026")).toBe(
      "/app/flocks/f1/summary?month=11&year=2026",
    );
  });
  it("uses the path of a FlockNerd URL and drops the fragment", () => {
    expect(notificationPath("https://flocknerd.com/app/history")).toBe("/app/history");
    expect(notificationPath("https://www.flocknerd.com/app#x")).toBe("/app");
  });
  it("trims", () => {
    expect(notificationPath("  /app/settings  ")).toBe("/app/settings");
  });
  it("keeps an encoded backslash as a local path", () => {
    expect(notificationPath("/%5Cexample.com")).toBe("/%5Cexample.com");
  });
  it("resolves harmless dot segments", () => {
    expect(notificationPath("/app/../app/history")).toBe("/app/history");
    expect(notificationPath("/app/./settings")).toBe("/app/settings");
  });
  it("rejects dot segments that collapse into another origin", () => {
    expect(notificationPath("/x/..//example.com/x")).toBeNull();
    expect(notificationPath("/x/%2e%2e//example.com/x")).toBeNull();
    expect(notificationPath("/%2e%2e//example.com")).toBeNull();
    expect(notificationPath("/x/.%2E//example.com")).toBeNull();
    expect(notificationPath("https://flocknerd.com/x/..//example.com")).toBeNull();
  });
  it("rejects other hosts, protocol-relative, backslash and control-character links", () => {
    expect(notificationPath("https://example.com/app")).toBeNull();
    expect(notificationPath("//example.com/app")).toBeNull();
    expect(notificationPath("/\\example.com/x")).toBeNull();
    expect(notificationPath("\\example.com")).toBeNull();
    expect(notificationPath("/app\n/x")).toBeNull();
    expect(notificationPath("/app\u0000")).toBeNull();
    expect(notificationPath("https://flocknerd.com\\@example.com/")).toBeNull();
    expect(notificationPath("https://flocknerd.com.example.com/app")).toBeNull();
    expect(notificationPath("https://user@flocknerd.com/app")).toBeNull();
    expect(notificationPath("https://example.com#@flocknerd.com")).toBeNull();
  });
  it("rejects scripts, relative paths and empty values", () => {
    expect(notificationPath("javascript:alert(1)")).toBeNull();
    expect(notificationPath("app")).toBeNull();
    expect(notificationPath("")).toBeNull();
    expect(notificationPath(null)).toBeNull();
    expect(notificationPath(undefined)).toBeNull();
  });
});

describe("groupNotifications", () => {
  const today = "2026-12-03";
  const item = (over: Partial<NotificationItem> & { id: string; date: string }): NotificationItem => ({
    title: "Title",
    message: "Message",
    read: false,
    link: `/link/${over.id}`,
    action: "",
    ...over,
  });

  it("groups by local day with when, meta, target and unread labels", () => {
    const seen: string[] = [];
    const groups = groupNotifications(
      [
        item({ id: "a", date: utcTimestamp(new Date(2026, 11, 3, 8, 0)) }),
        item({ id: "b", date: utcTimestamp(new Date(2026, 10, 28, 9, 0)), read: true }),
        item({ id: "g", date: "garbage", read: true }),
      ],
      today,
      (link) => {
        seen.push(link);
        return { to: link };
      },
    );
    expect(groups.map((g) => g.key)).toEqual(["today", "earlier"]);
    const [todayGroup, earlier] = groups;
    expect(todayGroup!.rows.map((r) => r.id)).toEqual(["a", "g"]);
    expect(todayGroup!.rows[1]!.when).toBe("");
    expect(todayGroup!.rows[1]!.meta).toBe("Message");
    expect(todayGroup!.rows[0]!.when).toBe("8:00 AM");
    expect(todayGroup!.rows[0]!.meta).toBe("8:00 AM · Message");
    expect(todayGroup!.rows[0]!.message).toBe("Message");
    expect(earlier!.rows[0]!.when).toBe("Sat, Nov 28");
    expect(seen).toEqual(["/link/a", "/link/b", "/link/g"]);
    expect(todayGroup!.rows[0]!.target).toEqual({ to: "/link/a" });
    expect(earlier!.rows[0]!.target).toEqual({ to: "/link/b" });
    expect(todayGroup!.unreadLabel).toBe("1 unread");
    expect(earlier!.unreadLabel).toBeNull();
  });

  it("adds the year to an earlier row from another year", () => {
    const groups = groupNotifications(
      [item({ id: "old", date: utcTimestamp(new Date(2025, 10, 28, 9, 0)) })],
      today,
      () => null,
    );
    expect(groups[0]!.key).toBe("earlier");
    expect(groups[0]!.rows[0]!.when).toBe("Fri, Nov 28, 2025");
    expect(groups[0]!.rows[0]!.target).toBeNull();
  });
});

describe("markAllRead", () => {
  const DONE = { done: true };
  const isDone = (e: unknown) => e === DONE;

  test("sends one at a time in order; an accepted rejection counts as done", async () => {
    const events: string[] = [];
    const settle: Record<string, () => void> = {};
    const send = (id: string) => {
      events.push(`start ${id}`);
      return new Promise<void>((resolve, reject) => {
        settle[id] = () => {
          events.push(`end ${id}`);
          if (id === "b") reject(new Error("x"));
          else if (id === "c") reject(DONE);
          else resolve();
        };
      });
    };
    const running = markAllRead(["a", "b", "c"], send, isDone);
    await Promise.resolve();
    expect(events).toEqual(["start a"]);
    settle.a!();
    await new Promise((r) => setTimeout(r, 0));
    expect(events).toEqual(["start a", "end a", "start b"]);
    settle.b!();
    await new Promise((r) => setTimeout(r, 0));
    settle.c!();
    expect(await running).toEqual({ failed: ["b"] });
    expect(events).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"]);
  });

  test("a send that throws synchronously counts as failed", async () => {
    const send = (id: string) => {
      if (id === "a") throw new Error("sync");
      return Promise.resolve();
    };
    expect(await markAllRead(["a", "b"], send, isDone)).toEqual({ failed: ["a"] });
  });

  test("an empty list sends nothing", async () => {
    let sent = 0;
    const result = await markAllRead(
      [],
      () => {
        sent += 1;
        return Promise.resolve();
      },
      isDone,
    );
    expect(sent).toBe(0);
    expect(result).toEqual({ failed: [] });
  });
});
