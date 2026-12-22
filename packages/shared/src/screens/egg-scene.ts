/** What today's eggs are shown in on the Today hero. */
export type EggContainer = "carton" | "basket";

/** Where each app keeps the carton or basket choice (secure store on the phone, localStorage on the web). */
export const EGG_CONTAINER_KEY = "eggContainer";

export function parseEggContainer(value: string | null | undefined): EggContainer {
  return value === "basket" ? "basket" : "carton";
}

/** Eggs in the scene: what is already logged today plus the draft about to be logged. */
export function eggsShown(input: { todayTotal: number; count: number }): number {
  return Math.max(0, input.todayTotal) + Math.max(0, input.count);
}
