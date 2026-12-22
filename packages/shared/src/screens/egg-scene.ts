/** What today's eggs are shown in on the Today hero. */
export type EggContainer = "carton" | "basket";

/** Where each app keeps the carton or basket choice (secure store on the phone, localStorage on the web). */
export const EGG_CONTAINER_KEY = "eggContainer";

export function parseEggContainer(value: string | null | undefined): EggContainer {
  return value === "basket" ? "basket" : "carton";
}
