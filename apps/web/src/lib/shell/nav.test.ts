import { describe, expect, test } from "bun:test";
import {
  activeNavKey,
  badgeText,
  flockIdFromPath,
  flockSwitchHref,
  isHomesteadPath,
  primaryNav,
  secondaryNav,
  unreadCount,
} from "./nav";

describe("activeNavKey", () => {
  test.each([
    ["/app/flocks", "flock"],
    ["/app/flocks/abc", "flock"],
    ["/app/flocks/abc/edit", "flock"],
    ["/app/flocks/abc/breeding", "flock"],
    ["/app/flocks/abc/summary", null],
    ["/app/flocksfoo", null],
    ["/app/logs", "logs"],
    ["/app/logs/", "logs"],
    ["/app/logs-old", null],
    ["/app/expenses", "expenses"],
    ["/app/notifications", "notifications"],
    ["/app/settings/", "settings"],
    ["/app", null],
    ["/app/onboarding", null],
  ])("%s -> %p", (path, key) => {
    expect(activeNavKey(path)).toBe(key as never);
  });
});

describe("nav lists", () => {
  test("primaryNav without a flock", () => {
    expect(primaryNav(null)[0]?.href).toBe("/app/flocks");
  });
  test("primaryNav with a flock", () => {
    const nav = primaryNav("f1");
    expect(nav.map((n) => n.href)).toEqual([
      "/app/flocks/f1",
      "/app/logs",
      "/app/expenses",
    ]);
    expect(nav.map((n) => n.label)).toEqual(["Flock", "Logs", "Expenses"]);
  });
  test("secondaryNav", () => {
    expect(secondaryNav.map((n) => n.href)).toEqual([
      "/app/notifications",
      "/app/settings",
    ]);
  });
});

describe("flockIdFromPath", () => {
  test("extracts id", () => {
    expect(flockIdFromPath("/app/flocks/f1/summary")).toBe("f1");
    expect(flockIdFromPath("/app/flocks/f1")).toBe("f1");
  });
  test("none", () => {
    expect(flockIdFromPath("/app/flocks")).toBeNull();
    expect(flockIdFromPath("/app/logs")).toBeNull();
  });
});

describe("flockSwitchHref", () => {
  test("summary keeps month and year", () => {
    expect(
      flockSwitchHref("/app/flocks/a/summary", "?month=03&year=2026", "b"),
    ).toBe("/app/flocks/b/summary?month=03&year=2026");
  });
  test("overview keeps range and months in original order", () => {
    expect(
      flockSwitchHref(
        "/app/flocks/a",
        "?statsRange=30&breedFilter=x&expenseMonths=6",
        "b",
      ),
    ).toBe("/app/flocks/b?statsRange=30&expenseMonths=6");
  });
  test("drops unkept params", () => {
    expect(flockSwitchHref("/app/flocks/a", "?breedFilter=x", "b")).toBe(
      "/app/flocks/b",
    );
    expect(flockSwitchHref("/app/flocks/a/edit", "?x=1", "b")).toBe(
      "/app/flocks/b/edit",
    );
    expect(flockSwitchHref("/app/flocks/a/summary", "", "b")).toBe(
      "/app/flocks/b/summary",
    );
  });
  test("unknown sub-page keeps no params", () => {
    expect(flockSwitchHref("/app/flocks/a/other", "?month=1", "b")).toBe(
      "/app/flocks/b/other",
    );
  });
  test("elsewhere is null", () => {
    expect(flockSwitchHref("/app/logs", "?page=2", "b")).toBeNull();
    expect(flockSwitchHref("/app/flocks", "", "b")).toBeNull();
  });
});

describe("unread badge", () => {
  test("unreadCount", () => {
    expect(unreadCount(undefined)).toBe(0);
    expect(unreadCount(null)).toBe(0);
    expect(
      unreadCount([{ read: false }, { read: true }, { read: null }]),
    ).toBe(1);
  });
  test("badgeText", () => {
    expect(badgeText(0)).toBeNull();
    expect(badgeText(7)).toBe("7");
    expect(badgeText(99)).toBe("99");
    expect(badgeText(120)).toBe("99+");
  });
});

describe("isHomesteadPath", () => {
  test.each(["/app", "/app/", "/app/trends", "/app/trends/", "/app/history", "/app/history/"])("%s -> true", (path) => {
    expect(isHomesteadPath(path)).toBe(true);
  });
  test.each(["/app/flocks", "/app/history/x", "/app/trendsx", "/app/settings", "/app//", "/", "", "/apps"])(
    "%p -> false",
    (path) => {
      expect(isHomesteadPath(path)).toBe(false);
    },
  );
});
