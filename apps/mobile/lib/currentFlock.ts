export function resolveCurrentFlockId(
  flocks: { id: string }[],
  defaultFlockId: string | null | undefined,
  selectedId: string | null,
): string | null {
  const has = (id: string | null | undefined): id is string => !!id && flocks.some(f => f.id === id);
  if (has(selectedId)) return selectedId;
  if (has(defaultFlockId)) return defaultFlockId;
  return flocks[0]?.id ?? null;
}

export function createSaveLock(onChange: (saving: boolean) => void): { begin(): () => void; saving(): boolean } {
  let count = 0;
  return {
    begin() {
      const was = count > 0;
      count += 1;
      if (!was) onChange(true);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        count -= 1;
        if (count === 0) onChange(false);
      };
    },
    saving: () => count > 0,
  };
}

export type QueryStatus = "pending" | "error" | "success";

/**
 * The current flock is only known once both the flock list and the user's default are known; on error it stays
 * null (never guess a flock, so a user with a default is not silently moved to another one).
 */
export function currentFlockState(input: {
  flocks: { id: string }[];
  flocksStatus: QueryStatus;
  defaultFlockId: string | null | undefined;
  userStatus: QueryStatus;
  selectedId: string | null;
}): { flockId: string | null; isLoading: boolean; error: boolean } {
  if (input.flocksStatus === "error" || input.userStatus === "error") {
    return { flockId: null, isLoading: false, error: true };
  }
  if (input.flocksStatus !== "success" || input.userStatus !== "success") {
    return { flockId: null, isLoading: true, error: false };
  }
  return {
    flockId: resolveCurrentFlockId(input.flocks, input.defaultFlockId, input.selectedId),
    isLoading: false,
    error: false,
  };
}
