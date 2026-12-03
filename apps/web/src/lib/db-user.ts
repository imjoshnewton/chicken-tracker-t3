/**
 * True only when currentUsr() found or created the database row. When it
 * can't, it falls back to the bare Clerk user, whose `id` is a Clerk id; that
 * object has no DB columns at all, so the presence of the `clerkId` column
 * (even when null) is the signal. Writes must never run as a Clerk-only user.
 */
export function isDbBackedUser<T extends { id?: unknown }>(
  usr: T | null | undefined,
): usr is T & { id: string; clerkId: string | null } {
  return !!usr && typeof usr.id === "string" && usr.id.length > 0 && "clerkId" in usr;
}

/**
 * True when the user row carries a deletion request: the account is being
 * deleted, so it can no longer read or write anything. A missing row is not
 * tombstoned (callers handle "missing" separately).
 */
export function isTombstoned(u: { deletionRequestedAt?: string | null } | null | undefined): boolean {
  return u?.deletionRequestedAt != null;
}
