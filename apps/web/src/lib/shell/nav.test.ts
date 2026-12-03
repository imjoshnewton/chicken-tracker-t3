import { describe, expect, test } from "bun:test";
import {
  acceptsFlockQuery,
  activeNavKey,
  badgeText,
  flockIdFromLocation,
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
    ["/app/flocks/a", "flock"],
    ["/app/flocks/a/summary", null],
    ["/app", "today"],
    ["/app/", "today"],
    ["/app/trends", "trends"],
    ["/app/trends/", "trends"],
    ["/app/history", "history"],
    ["/app/history/", "history"],
    ["/app/logs", null],
    ["/app/logs/", null],
    ["/app/logs-old", null],
    ["/app/expenses", null],
    ["/app/notifications", "notifications"],
    ["/app/settings/", "settings"],
    ["/app/onboarding", null],
    ["/apps", null],
  ])("%s -> %p", (path, key) => {
    expect(activeNavKey(path)).toBe(key as never);
  });
});

describe("nav lists", () => {
  test("primaryNav without a flock", () => {
    expect(primaryNav(null)[3]?.href).toBe("/app/flocks");
  });
  test("primaryNav with a flock", () => {
    const nav = primaryNav("f1");
    expect(nav.map((n) => n.href)).toEqual([
      "/app",
      "/app/trends",
      "/app/history",
      "/app/flocks/f1",
    ]);
    expect(nav.map((n) => n.label)).toEqual(["Today", "Trends", "History", "Flock"]);
    expect(nav.map((n) => n.key)).toEqual(["today", "trends", "history", "flock"]);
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
  test("a Homestead page with ?flock navigates to its bare path", () => {
    expect(flockSwitchHref("/app/history", "?flock=a", "b")).toBe("/app/history");
    expect(flockSwitchHref("/app/trends/", "?flock=a", "b")).toBe("/app/trends/");
    expect(flockSwitchHref("/app", "?x=1&flock=a", "b")).toBe("/app");
  });
  test("a Homestead page without ?flock only selects", () => {
    expect(flockSwitchHref("/app/history", "", "b")).toBeNull();
    expect(flockSwitchHref("/app", "?x=1", "b")).toBeNull();
  });
  test("?flock elsewhere is ignored", () => {
    expect(flockSwitchHref("/app/settings", "?flock=a", "b")).toBeNull();
  });
  test("summary keeps an old notification link's month", () => {
    expect(flockSwitchHref("/app/flocks/a/summary", "?month=11&year=2026", "b")).toBe(
      "/app/flocks/b/summary?month=11&year=2026",
    );
  });
});

describe("flockIdFromLocation", () => {
  test("a Homestead page's ?flock", () => {
    expect(flockIdFromLocation("/app/history", "?flock=b")).toBe("b");
    expect(flockIdFromLocation("/app", "?flock=b")).toBe("b");
    expect(flockIdFromLocation("/app/trends/", "flock=b")).toBe("b");
  });
  test("the path's flock wins over ?flock", () => {
    expect(flockIdFromLocation("/app/flocks/a", "?flock=b")).toBe("a");
  });
  test("?flock on other pages is ignored", () => {
    expect(flockIdFromLocation("/app/settings", "?flock=b")).toBeNull();
    expect(flockIdFromLocation("/app/logs", "?flock=b")).toBeNull();
  });
  test("none or empty", () => {
    expect(flockIdFromLocation("/app/history", "")).toBeNull();
    expect(flockIdFromLocation("/app/history", "?flock=")).toBeNull();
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
  test.each([
    "/app",
    "/app/",
    "/app/trends",
    "/app/trends/",
    "/app/history",
    "/app/history/",
    "/app/notifications",
    "/app/notifications/",
    "/app/flocks/a",
    "/app/flocks/a/",
    "/app/flocks/a/summary",
    "/app/flocks/a/summary/",
    "/app/settings",
    "/app/settings/",
    "/app/onboarding",
    "/app/onboarding/",
    // The same paths the layout treats as onboarding (isOnboardingPath), so the two never disagree.
    "/app/onboarding/x",
  ])("%s -> true", (path) => {
    expect(isHomesteadPath(path)).toBe(true);
  });
  test.each([
    "/app/flocks",
    "/app/flocks/",
    "/app/flocks/a/edit",
    "/app/flocks/a/breeding",
    "/app/flocks/a/summary/x",
    "/app/flocks//summary",
    "/app/flocks/a//",
    "/app/flocks//",
    "/app/history/x",
    "/app/trendsx",
    "/app/notificationsx",
    "/app/notifications/x",
    "/app/settings/x",
    "/app/settingsx",
    "/app/onboardingx",
    "/app//",
    "/",
    "",
    "/apps",
  ])(
    "%p -> false",
    (path) => {
      expect(isHomesteadPath(path)).toBe(false);
    },
  );
});

describe("acceptsFlockQuery", () => {
  test.each(["/app", "/app/trends/", "/app/history"])("%s -> true", (path) => {
    expect(acceptsFlockQuery(path)).toBe(true);
  });
  test.each(["/app/flocks/a", "/app/settings", "/app/notifications"])("%s -> false", (path) => {
    expect(acceptsFlockQuery(path)).toBe(false);
  });
});
