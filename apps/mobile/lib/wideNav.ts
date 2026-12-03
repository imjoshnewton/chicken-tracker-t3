/** Sidebar navigation on wide windows: which item is active, and what a press does to the (app) stack. */

export type NavKey = "today" | "trends" | "history" | "flock" | "notifications" | "settings";

export type NavPlan = { kind: "none" } | { kind: "tab" | "push"; href: string };

/** The (app) stack's tabs entry. */
export const TABS = "/(app)/(tabs)";

const TAB_KEYS: readonly NavKey[] = ["today", "trends", "history"];

/** The sidebar item for the current route, from `useSegments()`; null where none is active (Summary, auth). */
export function wideNavKey(segments: readonly string[]): NavKey | null {
  if (segments[0] !== "(app)") return null;
  const [, area, a, b] = segments;
  if (area === "(tabs)") {
    if (a === undefined || a === "index") return "today";
    if (a === "trends" || a === "history") return a;
    return null;
  }
  if (area === "flocks") {
    if (a !== "[flockId]") return null;
    return b === undefined || b === "index" || b === "edit" ? "flock" : null;
  }
  if (area === "notifications" || area === "settings") return area;
  if (area === "delete-account") return "settings";
  return null;
}

export function navHref(key: NavKey, flockId: string | null): string | null {
  switch (key) {
    case "today":
      return TABS;
    case "trends":
      return `${TABS}/trends`;
    case "history":
      return `${TABS}/history`;
    case "flock":
      return flockId ? `/(app)/flocks/${flockId}` : null;
    case "notifications":
      return "/(app)/notifications";
    case "settings":
      return "/(app)/settings";
  }
}

/** What pressing a sidebar item does, given where the app is (`flockId` is the route's, if any). */
export function sidebarNavPlan(
  at: { key: NavKey | null; flockId: string | null },
  target: NavKey,
  currentFlockId: string | null,
): NavPlan {
  const href = navHref(target, currentFlockId);
  if (!href) return { kind: "none" };
  if (at.key === target && (target !== "flock" || at.flockId === currentFlockId)) return { kind: "none" };
  return { kind: TAB_KEYS.includes(target) ? "tab" : "push", href };
}

/**
 * Switching flocks on the Flock screen or its Summary opens the new flock's Flock screen; elsewhere the page stays,
 * and so does re-picking the flock the route already shows (`routeFlockId`, when known).
 */
export function flockSwitchPlan(
  segments: readonly string[],
  newFlockId: string,
  routeFlockId: string | null = null,
): NavPlan {
  if (routeFlockId === newFlockId) return { kind: "none" };
  const [app, area, a, b] = segments;
  const onFlock = app === "(app)" && area === "flocks" && a === "[flockId]";
  if (onFlock && (b === undefined || b === "index" || b === "summary")) {
    return { kind: "push", href: `/(app)/flocks/${newFlockId}` };
  }
  return { kind: "none" };
}

/**
 * Model of what the executor does to the (app) stack (tests only): dismiss to the first entry, make it the tabs if
 * it is not, then switch tab or push.
 */
export function applyNavPlan(stack: readonly string[], plan: NavPlan): string[] {
  if (plan.kind === "none") return [...stack];
  const root = stack[0] === TABS ? stack[0] : TABS;
  return plan.kind === "tab" ? [root] : [root, plan.href];
}

export function backOf(stack: readonly string[]): string[] {
  return stack.slice(0, -1);
}

type NavStateLike = { routes?: readonly { name: string; state?: NavStateLike }[] } | undefined;

/** The nested state of the first route named `name`, searched depth-first from `state`. */
function findRouteState(state: NavStateLike, name: string): NavStateLike | null {
  for (const route of state?.routes ?? []) {
    if (route.name === name) return route.state ?? null;
    const found = findRouteState(route.state, name);
    if (found) return found;
  }
  return null;
}

/**
 * Whether the (app) stack starts with the tabs, from `useRootNavigationState()`. That is ExpoRoot's `__root`
 * navigator state, with the root layout's Slot and then (app) nested under it, so (app) is found at any depth.
 * Before the stack has state it is the anchored tabs (`unstable_settings`), so that reads as true.
 */
export function appStackRootIsTabs(rootState: NavStateLike): boolean {
  const first = findRouteState(rootState, "(app)")?.routes?.[0];
  return first ? first.name === "(tabs)" : true;
}
