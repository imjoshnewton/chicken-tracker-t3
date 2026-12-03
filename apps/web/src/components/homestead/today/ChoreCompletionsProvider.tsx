"use client";

import {
  createChoreCompletions,
  idsToSettle,
  type ChoreCompletion,
  type CompletionState,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { commitCompletion } from "../../../lib/screens/chore-commit";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";

type ChoreCompletions = ReturnType<typeof createChoreCompletions>;

type ChoreCompletionsValue = {
  /** Pending completions by task id: "undoable" during the undo window, then "saving" until confirmed. */
  states: Record<string, CompletionState>;
  /** Stable for the provider's lifetime (safe in effect dependencies). */
  controller: ChoreCompletions;
  /**
   * How many completions have failed to save in this shell. Bumped before the failed entry is
   * dropped from `states`, so a check made on that change already sees it. Stable.
   */
  failures(): number;
};

const ChoreCompletionsContext = createContext<ChoreCompletionsValue | null>(null);

/**
 * One chore-completion controller for the signed-in shell, so a pending completion survives
 * navigation and every screen sees it (Today ticks with a 4 s undo window; the edit dialog is not
 * opened on a pending chore). Pending ticks are committed when the tab is hidden, the route
 * changes, the current flock changes or the shell unmounts. Mounted inside CurrentFlockProvider.
 */
export function ChoreCompletionsProvider({ children }: { children: ReactNode }) {
  const { current } = useCurrentFlock();
  const flockId = current?.id ?? null;
  const pathname = usePathname();
  const utils = trpc.useUtils();
  const markComplete = trpc.tasks.markComplete.useMutation();
  // Same cache entry as Today reads for the current flock.
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId: flockId ?? "" }, { enabled: !!flockId });

  const [states, setStates] = useState<Record<string, CompletionState>>({});
  // Completions whose request resolved (id -> flock id), waiting for the refreshed list before they settle.
  const committed = useRef(new Map<string, string>());
  const [committedTick, setCommittedTick] = useState(0);

  const failureCount = useRef(0);
  const [failures] = useState(() => () => failureCount.current);

  const commitRef = useRef<(c: ChoreCompletion) => Promise<void>>(async () => {});
  commitRef.current = (c) =>
    commitCompletion(c, {
      markComplete: (input) => markComplete.mutateAsync(input),
      setFlockData: (id, update) => utils.flocks.getFlock.setData({ flockId: id }, (old) => update(old)),
      invalidateFlock: (id) => utils.flocks.getFlock.invalidate({ flockId: id }),
      markCommitted: (id, fid) => {
        committed.current.set(id, fid);
        setCommittedTick((n) => n + 1);
      },
      onError: () => {
        failureCount.current += 1;
        toast.error("Couldn't update the chore.");
      },
      now: () => new Date(),
    });

  const controllerRef = useRef<ChoreCompletions | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createChoreCompletions({
      schedule: (fn, ms) => setTimeout(fn, ms),
      cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      delayMs: 4000,
      commit: (c) => commitRef.current(c),
      onChange: setStates,
    });
  }
  const controller = controllerRef.current;

  // Hidden tab (switched away, minimised, closing): commit now, the undo toast is out of sight.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") controller.flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      controller.flush();
    };
  }, [controller]);
  // Leaving the route (the undo toast lives on Today) or switching flock commits pending ticks.
  useEffect(() => () => controller.flush(), [controller, pathname]);
  useEffect(() => () => controller.flush(), [controller, flockId]);

  // A saving chore settles only after its request resolved and the refreshed list shows it completed.
  useEffect(() => {
    for (const id of idsToSettle(committed.current, states, flockId, flockQuery.data?.tasks)) {
      if (controller.state(id) === "saving") controller.settle(id);
      committed.current.delete(id);
    }
  }, [controller, states, committedTick, flockId, flockQuery.data]);

  const value = useMemo(() => ({ states, controller, failures }), [states, controller, failures]);
  return <ChoreCompletionsContext.Provider value={value}>{children}</ChoreCompletionsContext.Provider>;
}

export function useChoreCompletions(): ChoreCompletionsValue {
  const value = useContext(ChoreCompletionsContext);
  if (!value) throw new Error("useChoreCompletions must be used inside ChoreCompletionsProvider");
  return value;
}
