import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { createSaveLock, currentFlockState, pinSelection, type SaveRelease } from "../lib/currentFlock";
import { trpc } from "../lib/trpc";

type FlockSummary = { id: string; name: string };

type CurrentFlockValue = {
  flockId: string | null;
  flock: FlockSummary | null;
  flocks: FlockSummary[];
  isLoading: boolean;
  error: unknown | null;
  retry(): void;
  /** Returns false (and changes nothing) while a save holds the lock. */
  selectFlock(id: string): boolean;
  saving: boolean;
  /** Release once, with `"failed"` when the request threw. */
  beginSave(): SaveRelease;
  /** Read now from the save lock (not the last render), for checks made inside callbacks. */
  isSaving(): boolean;
  /** How many saves have released `"failed"` so far. */
  saveFailures(): number;
};

const CurrentFlockContext = createContext<CurrentFlockValue | null>(null);

export function CurrentFlockProvider({ children }: { children: ReactNode }) {
  const flocksQuery = trpc.flocks.getFlocks.useQuery();
  const userQuery = trpc.auth.getUser.useQuery({ clerkId: "" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef<ReturnType<typeof createSaveLock> | null>(null);
  if (!lock.current) lock.current = createSaveLock(setSaving);

  const flocks = useMemo<FlockSummary[]>(
    () => (flocksQuery.data ?? []).map((f) => ({ id: f.id, name: f.name })),
    [flocksQuery.data],
  );
  const defaultFlockId = (userQuery.data as { defaultFlock?: string | null } | null | undefined)?.defaultFlock;
  const state = currentFlockState({
    flocks,
    flocksStatus: flocksQuery.status,
    flocksHasData: flocksQuery.data !== undefined,
    defaultFlockId,
    userStatus: userQuery.status,
    userHasData: userQuery.data !== undefined,
    selectedId,
  });
  const flockId = state.flockId;
  const flock = flocks.find((f) => f.id === flockId) ?? null;

  // Pin the resolved flock as the selection, so a later default change (here or on the web) never moves the
  // current flock. Set directly, not through selectFlock: a deleted flock's replacement applies even under a save.
  const resolved = !state.isLoading && !state.error;
  useEffect(() => {
    if (!resolved) return;
    const next = pinSelection(selectedId, flocks, flockId);
    if (next !== selectedId) setSelectedId(next);
  }, [resolved, selectedId, flocks, flockId]);

  const selectFlock = useCallback((id: string) => {
    if (lock.current?.saving()) return false;
    setSelectedId(id);
    return true;
  }, []);
  const { refetch: refetchFlocks } = flocksQuery;
  const { refetch: refetchUser } = userQuery;
  const retry = useCallback(() => {
    void refetchFlocks();
    void refetchUser();
  }, [refetchFlocks, refetchUser]);
  const error = state.error ? (flocksQuery.error ?? userQuery.error ?? true) : null;
  const beginSave = useCallback(() => lock.current!.begin(), []);
  const isSaving = useCallback(() => lock.current!.saving(), []);
  const saveFailures = useCallback(() => lock.current!.failures(), []);

  const value = useMemo<CurrentFlockValue>(
    () => ({
      flockId,
      flock,
      flocks,
      isLoading: state.isLoading,
      error,
      retry,
      selectFlock,
      saving,
      beginSave,
      isSaving,
      saveFailures,
    }),
    [flockId, flock, flocks, state.isLoading, error, retry, selectFlock, saving, beginSave, isSaving, saveFailures],
  );

  return <CurrentFlockContext.Provider value={value}>{children}</CurrentFlockContext.Provider>;
}

export function useCurrentFlock(): CurrentFlockValue {
  const value = useContext(CurrentFlockContext);
  if (!value) throw new Error("useCurrentFlock must be used inside CurrentFlockProvider");
  return value;
}
