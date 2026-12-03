import { utcTimestamp } from "@flocknerd/shared";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import { createChoreCompletions, type ChoreCompletion, type CompletionState } from "../lib/choreCompletions";
import { idsToSettle, withTaskCompleted } from "../lib/choreRows";
import { showErrorToast } from "../lib/toast";
import { trpc } from "../lib/trpc";
import { useCurrentFlock } from "./CurrentFlockProvider";

type ChoreCompletions = ReturnType<typeof createChoreCompletions>;

type ChoreCompletionsValue = {
  /** Pending completions by task id: "undoable" during the undo window, then "saving" until confirmed. */
  states: Record<string, CompletionState>;
  /** Stable for the provider's lifetime (safe in effect dependencies). */
  controller: ChoreCompletions;
};

const ChoreCompletionsContext = createContext<ChoreCompletionsValue | null>(null);

/**
 * One chore-completion controller for the whole signed-in app, so a pending completion survives navigation and
 * every screen sees it (Today ticks with an undo window; flock detail commits at once; the edit form refuses a
 * pending chore). Pending ticks are committed when the app goes to the background, the current flock changes or
 * the provider unmounts. Mounted inside CurrentFlockProvider.
 */
export function ChoreCompletionsProvider({ children }: { children: ReactNode }) {
  const { flockId, beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const markComplete = trpc.tasks.markComplete.useMutation();
  // Same cache entry as the Today and flock detail screens read for the current flock.
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId: flockId ?? "" }, { enabled: !!flockId });

  const [states, setStates] = useState<Record<string, CompletionState>>({});
  // Completions whose request resolved (id -> flock id), waiting for the refreshed list before they settle.
  const committed = useRef(new Map<string, string>());
  const [committedTick, setCommittedTick] = useState(0);

  const commitChore = useRef<(c: ChoreCompletion) => Promise<void>>(async () => {});
  commitChore.current = async (c) => {
    const release = beginSave();
    let ok = false;
    try {
      let saved: { completedAt: string | null } | undefined;
      try {
        saved = await markComplete.mutateAsync({ id: c.id, recurrence: c.recurrence });
        ok = true;
      } catch (e) {
        showErrorToast("Couldn't update the chore.");
        throw e;
      }
      // The saved result goes straight into that flock's cached detail (the key every screen reads), so the chore
      // shows as confirmed without waiting for a refetch.
      const completedAt = saved?.completedAt ?? utcTimestamp(new Date());
      utils.flocks.getFlock.setData({ flockId: c.flockId }, (old) => withTaskCompleted(old, c.id, completedAt));
      committed.current.set(c.id, c.flockId);
      setCommittedTick((n) => n + 1);
      // Not awaited: the save is done, so the lock isn't held through the refetch (and its retries).
      void utils.flocks.getFlock.invalidate().catch(() => {});
    } finally {
      release(ok ? "ok" : "failed");
    }
  };

  const controllerRef = useRef<ChoreCompletions | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createChoreCompletions({
      schedule: (fn, ms) => setTimeout(fn, ms),
      cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      delayMs: 4000,
      commit: (c) => commitChore.current(c),
      onChange: setStates,
    });
  }
  const controller = controllerRef.current;

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") controller.flush();
    });
    return () => {
      sub.remove();
      controller.flush();
    };
  }, [controller]);
  // A switch to another flock commits the previous flock's pending ticks, so their undo toast doesn't linger.
  useEffect(() => () => controller.flush(), [controller, flockId]);

  // A saving chore settles only after its request resolved and the refreshed list shows it completed.
  useEffect(() => {
    for (const id of idsToSettle(committed.current, states, flockId, flockQuery.data?.tasks)) {
      if (controller.state(id) === "saving") controller.settle(id);
      committed.current.delete(id);
    }
  }, [controller, states, committedTick, flockId, flockQuery.data]);

  const value = useMemo(() => ({ states, controller }), [states, controller]);
  return <ChoreCompletionsContext.Provider value={value}>{children}</ChoreCompletionsContext.Provider>;
}

export function useChoreCompletions(): ChoreCompletionsValue {
  const value = useContext(ChoreCompletionsContext);
  if (!value) throw new Error("useChoreCompletions must be used inside ChoreCompletionsProvider");
  return value;
}
