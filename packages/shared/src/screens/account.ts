/** The word a person types to confirm deleting their account. */
export const DELETE_ACCOUNT_CONFIRMATION = "DELETE";

/** True when the text, trimmed and in any case, is the confirmation word. */
export function deleteConfirmationMatches(text: string): boolean {
  return text.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION;
}

/** The server's answer while a deleted account is being removed. */
export const ACCOUNT_DELETION_PENDING = "Account deletion in progress";

/** The server's answer when the signed-in user has no database row. */
export const MISSING_ACCOUNT_MESSAGE = "User not found in database";

/** What deleting an account removes, as shown in the confirmation. */
export const DELETE_ACCOUNT_ITEMS = [
  "Your flocks and breeds",
  "Every egg log and expense",
  "Chores and notifications",
  "Breed and flock photos",
  "Your sign-in (Apple, Google or email)",
] as const;

/** What happened to the account's Sign in with Apple authorization when it was deleted. */
export type AppleRevocation = "revoked" | "not-apple" | "manual-required";

/** Whether deletion finished now, or the rest is left to the scheduled finisher. */
export type DeletionCompletion = "done" | "scheduled";

/** The server's answer when deleting the account failed part way; retrying picks up where it stopped. */
export const DELETE_ACCOUNT_FAILED = "Couldn't finish deleting your account. Try again.";

/** The server's answer when Apple wouldn't exchange or revoke the authorization; nothing was deleted. */
export const APPLE_REVOKE_FAILED = "Couldn't remove Sign in with Apple. Try again.";

/** The server's answer when the Apple ID that confirmed isn't linked to this account; nothing was deleted. */
export const APPLE_ID_MISMATCH = "That Apple ID isn't the one on this account.";
