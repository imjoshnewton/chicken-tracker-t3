import { todayDateOnly, type DateOnly } from "@flocknerd/shared";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { msUntilNextLocalMidnight } from "../lib/localDay";

/**
 * Today's local calendar date. Rolls over at local midnight (timer re-armed each day) and is re-checked
 * whenever the app becomes active.
 */
export function useToday(): DateOnly {
  const [today, setToday] = useState<DateOnly>(() => todayDateOnly());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => setToday((prev) => {
      const next = todayDateOnly();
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
    arm();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        check();
        arm();
      }
    });
    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, []);

  return today;
}
