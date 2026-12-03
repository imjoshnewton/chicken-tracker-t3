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

/**
 * The selection to store once the current flock resolves: a selection that still exists stays; otherwise (none
 * yet, or its flock was deleted) the resolved flock is pinned, so a later default change never moves it.
 */
export function pinSelection(selectedId: string | null, flocks: { id: string }[], resolvedId: string | null): string | null {
  if (selectedId && flocks.some((f) => f.id === selectedId)) return selectedId;
  return resolvedId;
}

export type SaveOutcome = "ok" | "failed";
export type SaveRelease = (outcome?: SaveOutcome) => void;

/**
 * Counts saves in flight. Each `begin()` returns a release, called once in a `finally` with the outcome
 * (`"failed"` when the request threw; no argument means `"ok"`). Releases are idempotent: only the first call
 * counts, including its outcome. `failures()` counts releases that reported `"failed"`.
 */
export function createSaveLock(onChange: (saving: boolean) => void): {
  begin(): SaveRelease;
  saving(): boolean;
  failures(): number;
} {
  let count = 0;
  let failures = 0;
  return {
    begin() {
      const was = count > 0;
      count += 1;
      if (!was) onChange(true);
      let released = false;
      return (outcome: SaveOutcome = "ok") => {
        if (released) return;
        released = true;
        if (outcome === "failed") failures += 1;
        count -= 1;
        if (count === 0) onChange(false);
      };
    },
    saving: () => count > 0,
    failures: () => failures,
  };
}

export type QueryStatus = "pending" | "error" | "success";

/**
 * The current flock is only known once both the flock list and the user's default are known; on error it stays
 * null (never guess a flock, so a user with a default is not silently moved to another one). A query that already
 * has data (`*HasData`, i.e. `data !== undefined`) counts as loaded even if a background refetch failed, so a
 * failed refresh never blanks the app. `*HasData` defaults to `status === "success"`.
 */
export function currentFlockState(input: {
  flocks: { id: string }[];
  flocksStatus: QueryStatus;
  flocksHasData?: boolean;
  defaultFlockId: string | null | undefined;
  userStatus: QueryStatus;
  userHasData?: boolean;
  selectedId: string | null;
}): { flockId: string | null; isLoading: boolean; error: boolean } {
  const effective = (status: QueryStatus, hasData: boolean | undefined): QueryStatus =>
    (hasData ?? status === "success") ? "success" : status === "error" ? "error" : "pending";
  const flocksStatus = effective(input.flocksStatus, input.flocksHasData);
  const userStatus = effective(input.userStatus, input.userHasData);
  if (flocksStatus === "error" || userStatus === "error") {
    return { flockId: null, isLoading: false, error: true };
  }
  if (flocksStatus !== "success" || userStatus !== "success") {
    return { flockId: null, isLoading: true, error: false };
  }
  return {
    flockId: resolveCurrentFlockId(input.flocks, input.defaultFlockId, input.selectedId),
    isLoading: false,
    error: false,
  };
}
