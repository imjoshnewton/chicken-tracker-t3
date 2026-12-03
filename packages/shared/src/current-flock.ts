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
