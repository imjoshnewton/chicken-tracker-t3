export type AddButtonAction = "open" | "loading" | "error" | "noFlock";

export function addButtonAction(input: { flockId: string | null; isLoading: boolean; error: unknown | null }): AddButtonAction {
  if (input.flockId) return "open";
  if (input.error) return "error";
  if (input.isLoading) return "loading";
  return "noFlock";
}
