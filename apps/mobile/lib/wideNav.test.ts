import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  TABS,
  appStackRootIsTabs,
  applyNavPlan,
  backOf,
  flockSwitchPlan,
  navHref,
  sidebarNavPlan,
  wideNavKey,
} from "./wideNav";

const T = TABS;
const FLOCK = ["(app)", "flocks", "[flockId]"];

describe("wideNavKey", () => {
  it("maps the tabs", () => {
    expect(wideNavKey(["(app)", "(tabs)"])).toBe("today");
    expect(wideNavKey(["(app)", "(tabs)", "index"])).toBe("today");
    expect(wideNavKey(["(app)", "(tabs)", "trends"])).toBe("trends");
    expect(wideNavKey(["(app)", "(tabs)", "history"])).toBe("history");
  });
  it("leaves the hidden legacy settings tab unmatched", () => {
    expect(wideNavKey(["(app)", "(tabs)", "settings"])).toBeNull();
  });
  it("maps the Flock screen and its edit page, not the Summary", () => {
    expect(wideNavKey(FLOCK)).toBe("flock");
    expect(wideNavKey([...FLOCK, "edit"])).toBe("flock");
    expect(wideNavKey([...FLOCK, "summary"])).toBeNull();
  });
  it("maps Notifications and Settings", () => {
    expect(wideNavKey(["(app)", "notifications"])).toBe("notifications");
    expect(wideNavKey(["(app)", "settings"])).toBe("settings");
  });
  it("keeps Settings active on Delete account", () => {
    expect(wideNavKey(["(app)", "delete-account"])).toBe("settings");
  });
  it("is null outside the app", () => {
    expect(wideNavKey(["(auth)", "sign-in"])).toBeNull();
    expect(wideNavKey([])).toBeNull();
  });
});

describe("navHref", () => {
  it("gives each destination's href", () => {
    expect(navHref("today", "a")).toBe("/(app)/(tabs)");
    expect(navHref("trends", "a")).toBe("/(app)/(tabs)/trends");
    expect(navHref("history", "a")).toBe("/(app)/(tabs)/history");
    expect(navHref("flock", "a")).toBe("/(app)/flocks/a");
    expect(navHref("notifications", "a")).toBe("/(app)/notifications");
    expect(navHref("settings", "a")).toBe("/(app)/settings");
  });
  it("has no Flock href without a flock", () => {
    expect(navHref("flock", null)).toBeNull();
  });
});

describe("sidebarNavPlan", () => {
  it("does nothing for the current destination", () => {
    expect(sidebarNavPlan({ key: "today", flockId: null }, "today", "a")).toEqual({ kind: "none" });
    expect(sidebarNavPlan({ key: "flock", flockId: "a" }, "flock", "a")).toEqual({ kind: "none" });
  });
  it("switches tab from the Summary", () => {
    expect(sidebarNavPlan({ key: null, flockId: "a" }, "today", "a")).toEqual({ kind: "tab", href: "/(app)/(tabs)" });
  });
  it("pushes pushed screens", () => {
    expect(sidebarNavPlan({ key: "trends", flockId: null }, "settings", "a")).toEqual({
      kind: "push",
      href: "/(app)/settings",
    });
    expect(sidebarNavPlan({ key: "flock", flockId: "a" }, "flock", "b")).toEqual({
      kind: "push",
      href: "/(app)/flocks/b",
    });
  });
  it("does nothing for Flock without a flock", () => {
    expect(sidebarNavPlan({ key: "today", flockId: null }, "flock", null)).toEqual({ kind: "none" });
  });
});

describe("flockSwitchPlan", () => {
  it("opens the new flock from the Flock screen and the Summary", () => {
    expect(flockSwitchPlan(FLOCK, "b")).toEqual({ kind: "push", href: "/(app)/flocks/b" });
    expect(flockSwitchPlan([...FLOCK, "summary"], "b")).toEqual({ kind: "push", href: "/(app)/flocks/b" });
  });
  it("keeps the page when re-picking the flock it shows", () => {
    expect(flockSwitchPlan(FLOCK, "a", "a")).toEqual({ kind: "none" });
    expect(flockSwitchPlan([...FLOCK, "summary"], "a", "a")).toEqual({ kind: "none" });
    expect(flockSwitchPlan([...FLOCK, "summary"], "b", "a")).toEqual({ kind: "push", href: "/(app)/flocks/b" });
  });
  it("leaves other routes alone", () => {
    expect(flockSwitchPlan([...FLOCK, "edit"], "b")).toEqual({ kind: "none" });
    expect(flockSwitchPlan(["(app)", "(tabs)"], "b")).toEqual({ kind: "none" });
  });
});

describe("applyNavPlan (stack outcomes)", () => {
  const today = sidebarNavPlan({ key: "settings", flockId: null }, "today", "a");
  const summarySwitch = flockSwitchPlan([...FLOCK, "summary"], "b");
  const flockSwitch = flockSwitchPlan(FLOCK, "b");

  it("Summary A switched to B leaves tabs then Flock B, and Back has no path to A", () => {
    const after = applyNavPlan([T, "/(app)/flocks/a", "/(app)/flocks/a/summary"], summarySwitch);
    expect(after).toEqual([T, "/(app)/flocks/b"]);
    expect(backOf(after)).toEqual([T]);
  });
  it("Flock A switched to B", () => {
    expect(applyNavPlan([T, "/(app)/flocks/a"], flockSwitch)).toEqual([T, "/(app)/flocks/b"]);
  });
  it("Edit is left alone", () => {
    const stack = [T, "/(app)/flocks/a", "/(app)/flocks/a/edit"];
    expect(applyNavPlan(stack, flockSwitchPlan([...FLOCK, "edit"], "b"))).toEqual(stack);
  });
  it("Today from Settings pops back to the same tabs entry", () => {
    const stack = [T, "/(app)/settings"];
    const after = applyNavPlan(stack, today);
    expect(after).toEqual([T]);
    expect(after[0]).toBe(stack[0]);
  });
  it("a cold deep link to Summary A switched to B starts from the tabs", () => {
    const after = applyNavPlan(["/(app)/flocks/a/summary"], summarySwitch);
    expect(after).toEqual([TABS, "/(app)/flocks/b"]);
    expect(backOf(after)).toEqual([TABS]);
  });
  it("a cold deep link to Notifications, then Today, leaves only the tabs", () => {
    expect(applyNavPlan(["/(app)/notifications"], today)).toEqual([TABS]);
  });
  it("none leaves the stack unchanged", () => {
    const stack = [T, "/(app)/settings"];
    expect(applyNavPlan(stack, { kind: "none" })).toEqual(stack);
  });
});

describe("appStackRootIsTabs", () => {
  // The real shape of useRootNavigationState() (expo-router 6): ExpoRoot's `__root` navigator, whose single
  // `__root` screen is the root layout; its Slot holds (app), whose state is the (app) stack.
  type Route = { name: string; params?: object; state?: { routes: Route[] } };
  const root = (appRoutes?: Route[]) => ({
    routes: [
      {
        name: "__root",
        state: {
          routes: [{ name: "(app)", state: appRoutes ? { routes: appRoutes } : undefined }],
        },
      },
    ],
  });
  const tabs: Route = { name: "(tabs)", state: { routes: [{ name: "index" }, { name: "trends" }] } };

  it("is true for the anchored stack", () => {
    expect(appStackRootIsTabs(root([tabs]))).toBe(true);
    expect(appStackRootIsTabs(root([tabs, { name: "flocks/[flockId]/summary", params: { flockId: "a" } }]))).toBe(
      true,
    );
  });
  it("is false for a cold deep link to Summary A with no tabs", () => {
    expect(appStackRootIsTabs(root([{ name: "flocks/[flockId]/summary", params: { flockId: "a" } }]))).toBe(false);
  });
  it("finds (app) beside the auth group", () => {
    const state = root([{ name: "notifications" }]);
    state.routes[0]!.state.routes.unshift({ name: "(auth)", state: undefined });
    expect(appStackRootIsTabs(state)).toBe(false);
  });
  it("assumes the anchored tabs before the stack has state", () => {
    expect(appStackRootIsTabs(root())).toBe(true);
    expect(appStackRootIsTabs(undefined)).toBe(true);
  });
});

describe("(app) layout anchor", () => {
  it("anchors the (app) stack to the tabs", () => {
    const source = readFileSync(join(import.meta.dir, "../app/(app)/_layout.tsx"), "utf8");
    expect(source).toMatch(
      /export const unstable_settings = \{\s*initialRouteName:\s*"\(tabs\)",?\s*\}/,
    );
  });
});
