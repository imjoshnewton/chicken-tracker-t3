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
