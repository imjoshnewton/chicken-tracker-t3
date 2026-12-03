import { clerkClient } from "@clerk/nextjs/server";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";

/** The slice of Clerk's backend client the account flows use. */
type ClerkUsersClient = {
  users: {
    deleteUser(id: string): Promise<unknown>;
    getUser(id: string): Promise<{ externalAccounts: Array<{ provider: string; externalId: string }> }>;
  };
};

// The Backend API reports external account providers as `oauth_<name>`; the SDK's OAuthProvider type names
// them bare (`apple`). Accept both.
const APPLE_PROVIDERS = new Set(["oauth_apple", "apple"]);

const isNotFound = (error: unknown) => isClerkAPIResponseError(error) && error.status === 404;

export function createClerkAdmin(getClient: () => Promise<ClerkUsersClient>) {
  return {
    /** Deletes the Clerk user. A user Clerk no longer has is `"missing"`; any other failure rejects. */
    async deleteUser(id: string): Promise<"deleted" | "missing"> {
      try {
        await (await getClient()).users.deleteUser(id);
        return "deleted";
      } catch (error) {
        if (isNotFound(error)) return "missing";
        throw error;
      }
    },

    /** Whether Clerk still has this user. */
    async exists(id: string): Promise<boolean> {
      try {
        await (await getClient()).users.getUser(id);
        return true;
      } catch (error) {
        if (isNotFound(error)) return false;
        throw error;
      }
    },

    /** The Sign in with Apple subjects linked to this Clerk user (none when Clerk no longer has it). */
    async appleSubjects(id: string): Promise<string[]> {
      try {
        const clerkUser = await (await getClient()).users.getUser(id);
        return clerkUser.externalAccounts
          .filter((a) => APPLE_PROVIDERS.has(a.provider))
          .map((a) => a.externalId);
      } catch (error) {
        if (isNotFound(error)) return [];
        throw error;
      }
    },
  };
}

export type ClerkAdmin = ReturnType<typeof createClerkAdmin>;

export const clerkAdmin = createClerkAdmin(clerkClient);
