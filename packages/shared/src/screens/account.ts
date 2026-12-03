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
