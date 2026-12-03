import { router, useGlobalSearchParams, useRootNavigationState, useSegments, type Href } from "expo-router";

import {
  TABS,
  appStackRootIsTabs,
  flockSwitchPlan,
  sidebarNavPlan,
  wideNavKey,
  type NavKey,
  type NavPlan,
} from "../lib/wideNav";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";

/**
 * Runs a sidebar plan on the (app) stack: pop to its first entry (the existing tabs, so tab state survives), make
 * that the tabs if a cold deep link left something else there, then switch tab or push.
 */
function runNavPlan(plan: NavPlan, rootIsTabs: boolean) {
  if (plan.kind === "none") return;
  if (router.canDismiss()) router.dismissAll();
  if (!rootIsTabs) router.replace(TABS as Href);
  if (plan.kind === "tab") router.navigate(plan.href as Href);
  else router.push(plan.href as Href);
}

/** The sidebar's navigation: where the (app) stack is, going to a sidebar destination, and following a flock switch. */
export function useWideNav() {
  const { flockId } = useCurrentFlock();
  const segments = useSegments();
  const params = useGlobalSearchParams<{ flockId?: string }>();
  const rootState = useRootNavigationState();

  const active = wideNavKey(segments);
  const routeFlockId = typeof params.flockId === "string" ? params.flockId : null;
  const rootIsTabs = appStackRootIsTabs(rootState as Parameters<typeof appStackRootIsTabs>[0]);

  const go = (target: NavKey, currentFlockId: string | null = flockId) =>
    runNavPlan(sidebarNavPlan({ key: active, flockId: routeFlockId }, target, currentFlockId), rootIsTabs);
  const followSwitch = (newFlockId: string) =>
    runNavPlan(flockSwitchPlan(segments, newFlockId, routeFlockId), rootIsTabs);

  return { active, go, followSwitch };
}
