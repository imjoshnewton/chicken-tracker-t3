import { ONBOARDING_DESCRIPTION_MAX, ONBOARDING_NAME_MAX, type GroupField } from "./onboarding";

/** The summary's flock: the saved one, else a named draft from the flock step, else none. */
export function summaryFlockView(
  loaded: { name: string; type: string | null } | null,
  draft: { name?: string; type?: string } | undefined,
): { name: string; type: string | null } | null {
  if (loaded) return loaded;
  const name = draft?.name?.trim();
  if (!name) return null;
  return { name, type: draft?.type?.trim() || null };
}

export const ONBOARDING_FLOCK_MESSAGES = {
  name: "Name your flock.",
  long: `Keep the name under ${ONBOARDING_NAME_MAX} characters and the description under ${ONBOARDING_DESCRIPTION_MAX}.`,
} as const;

export const ONBOARDING_GROUP_MESSAGES: Record<GroupField, string> = {
  breed: "Enter the breed.",
  count: "Enter a whole number of hens, 1 or more.",
  rate: "Enter eggs per year, like 280 or 250–300.",
  long: `Keep the breed and name under ${ONBOARDING_NAME_MAX} characters and the description under ${ONBOARDING_DESCRIPTION_MAX}.`,
};

export const ONBOARDING_EGG_LOG_MESSAGES: Record<"date" | "future" | "count" | "long", string> = {
  date: "Choose the day you collected them.",
  future: "Pick today or an earlier day.",
  count: "Enter how many eggs, 1 or more.",
  long: "Keep notes under 500 characters.",
};

export const STEP_SAVE_FAILED = "Couldn't save this step. Try again.";
export const STEP_TRANSITION_FAILED = "Saved, but couldn't continue. Try again.";
export const ONBOARDING_NO_FLOCK_MESSAGE = "Your flock is gone. Name a flock to continue.";
