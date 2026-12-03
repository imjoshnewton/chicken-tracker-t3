import { currentUsr } from "@lib/auth";
import { isDbBackedUser, isTombstoned } from "@lib/db-user";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";

/**
 * The signed-in user's database id. Server actions are reachable by POST from
 * any route, so every action that touches user data calls this first and never
 * trusts a userId sent by the client. Fails closed unless the user has a
 * database row (see isDbBackedUser).
 */
export async function requireUserId(): Promise<string> {
  const user = await currentUsr();
  // A Clerk-only fallback user (no database row) is not signed in for our data.
  if (!isDbBackedUser(user)) {
    throw new Error("Unauthorized");
  }
  // The account is being deleted: no further reads or writes as this user.
  if (isTombstoned(user)) {
    throw new Error(ACCOUNT_DELETION_PENDING);
  }
  return user.id;
}
