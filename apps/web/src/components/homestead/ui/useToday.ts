"use client";

import type { DateOnly } from "@flocknerd/shared";
import { useEffect, useSyncExternalStore } from "react";
import { todayStore } from "../../../lib/screens/today-store";

/**
 * The browser's local calendar day; `null` on the server and in the hydration render. Rolls over
 * at local midnight while the tab stays open, and rechecks when the tab becomes visible or the
 * window regains focus (timers are throttled in background tabs and stop while asleep).
 */
export function useToday(): DateOnly | null {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") todayStore.recheck();
    };
    const onFocus = () => todayStore.recheck();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return useSyncExternalStore(todayStore.subscribe, todayStore.get, () => null);
}
