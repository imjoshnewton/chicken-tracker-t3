import { describe, expect, test } from "bun:test";
import { notificationsSubtitle, rowLabels } from "./notifications";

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
