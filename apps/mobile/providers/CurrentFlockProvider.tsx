import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { createSaveLock, resolveCurrentFlockId } from "../lib/currentFlock";
import { trpc } from "../lib/trpc";

type FlockSummary = { id: string; name: string };

type CurrentFlockValue = {
  flockId: string | null;
  flock: FlockSummary | null;
  flocks: FlockSummary[];
  isLoading: boolean;
  selectFlock(id: string): void;
  saving: boolean;
  beginSave(): () => void;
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
  const flockId = resolveCurrentFlockId(flocks, defaultFlockId, selectedId);
  const flock = flocks.find((f) => f.id === flockId) ?? null;

  const selectFlock = useCallback((id: string) => {
    if (lock.current?.saving()) return;
    setSelectedId(id);
  }, []);
  const beginSave = useCallback(() => lock.current!.begin(), []);

  const value = useMemo<CurrentFlockValue>(
    () => ({
      flockId,
      flock,
      flocks,
      isLoading: flocksQuery.isLoading || userQuery.isLoading,
      selectFlock,
      saving,
      beginSave,
    }),
    [flockId, flock, flocks, flocksQuery.isLoading, userQuery.isLoading, selectFlock, saving, beginSave],
  );

  return <CurrentFlockContext.Provider value={value}>{children}</CurrentFlockContext.Provider>;
}

export function useCurrentFlock(): CurrentFlockValue {
  const value = useContext(CurrentFlockContext);
  if (!value) throw new Error("useCurrentFlock must be used inside CurrentFlockProvider");
  return value;
}
