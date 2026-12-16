import { todayDateOnly, type DateOnly } from "@flocknerd/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { msUntilNextLocalMidnight } from "../lib/localDay";

/** The local day, or in demo mode (screenshots) the pinned spring day the demo fixtures are built from. */
const currentDay = (): DateOnly =>
  process.env.EXPO_PUBLIC_DEMO === "1"
    ? // Required lazily inside the gate, so a Release bundle carries no demo code.
      (require("../lib/demo/today") as typeof import("../lib/demo/today")).demoToday()
    : todayDateOnly();

function useTodayClock(): { today: DateOnly; recheck(): void } {
  const [today, setToday] = useState<DateOnly>(() => currentDay());
  const recheckRef = useRef<() => void>(() => {});

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => setToday((prev) => {
      const next = currentDay();
      return next === prev ? prev : next;
    });
    const arm = () => {
      if (timer) clearTimeout(timer);
      // +1s so the timer never fires just before midnight.
      timer = setTimeout(() => {
        check();
        arm();
      }, msUntilNextLocalMidnight(new Date()) + 1000);
    };
    const recheck = () => {
      check();
      arm();
    };
    recheckRef.current = recheck;
    arm();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") recheck();
    });
    return () => {
      recheckRef.current = () => {};
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, []);

  const recheck = useCallback(() => recheckRef.current(), []);
  return { today, recheck };
}

/**
 * Today's local calendar date. Rolls over at local midnight (timer re-armed each day) and is re-checked
 * whenever the app becomes active.
 */
export function useToday(): DateOnly {
  return useTodayClock().today;
}

/** `useToday`, also re-checked each time the calling screen gains focus. Use inside a navigator screen. */
export function useTodayOnFocus(): DateOnly {
  const { today, recheck } = useTodayClock();
  useFocusEffect(recheck);
  return today;
}
