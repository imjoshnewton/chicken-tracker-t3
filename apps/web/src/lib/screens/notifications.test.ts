import { describe, expect, test } from "bun:test";
import { markAllRead, notificationsSubtitle, rowLabels } from "./notifications";

describe("notificationsSubtitle", () => {
  test("counts unread, or says all read", () => {
    expect(notificationsSubtitle(2)).toBe("2 unread");
    expect(notificationsSubtitle(1)).toBe("1 unread");
    expect(notificationsSubtitle(0)).toBe("All read");
  });
});

describe("rowLabels", () => {
  const title = "Refill feeder is due";
  test("a row with a target gets View and no Mark read", () => {
    expect(rowLabels({ title, target: "/app", unread: true })).toEqual({
      view: "View: Refill feeder is due",
      markRead: null,
    });
  });
  test("an unread row without a target gets Mark read", () => {
    expect(rowLabels({ title, target: null, unread: true })).toEqual({
      view: null,
      markRead: "Mark read: Refill feeder is due",
    });
  });
  test("a read row without a target gets neither", () => {
    expect(rowLabels({ title, target: null, unread: false })).toEqual({ view: null, markRead: null });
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
