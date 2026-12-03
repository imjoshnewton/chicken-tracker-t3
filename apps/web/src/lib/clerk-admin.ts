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

/**
 * How long one Clerk call may take. Deletion and provisioning call Clerk while holding a pooled transaction
 * and advisory locks, so a hung request must not pin them; a timeout is an ordinary (retryable) failure.
 */
export const CLERK_TIMEOUT_MS = 10_000;

/** A Clerk call took longer than its timeout. The request itself may still complete. */
export class ClerkTimeoutError extends Error {
  constructor(readonly operation: string) {
    super(`Clerk ${operation} timed out`);
    this.name = "ClerkTimeoutError";
  }
}

function withTimeout<T>(operation: string, ms: number, run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ClerkTimeoutError(operation)), ms);
  });
  return Promise.race([run(), timeout]).finally(() => clearTimeout(timer));
}

export function createClerkAdmin(
  getClient: () => Promise<ClerkUsersClient>,
  opts: { timeoutMs?: number } = {},
) {
  const timeoutMs = opts.timeoutMs ?? CLERK_TIMEOUT_MS;
  const call = <T>(operation: string, fn: (client: ClerkUsersClient) => Promise<T>) =>
    withTimeout(operation, timeoutMs, async () => fn(await getClient()));
  return {
    /** Deletes the Clerk user. A user Clerk no longer has is `"missing"`; any other failure rejects. */
    async deleteUser(id: string): Promise<"deleted" | "missing"> {
      try {
        await call("deleteUser", (c) => c.users.deleteUser(id));
        return "deleted";
      } catch (error) {
        if (isNotFound(error)) return "missing";
        throw error;
      }
    },

    /** Whether Clerk still has this user. */
    async exists(id: string): Promise<boolean> {
      try {
        await call("getUser", (c) => c.users.getUser(id));
        return true;
      } catch (error) {
        if (isNotFound(error)) return false;
        throw error;
      }
    },

    /** The Sign in with Apple subjects linked to this Clerk user (none when Clerk no longer has it). */
    async appleSubjects(id: string): Promise<string[]> {
      try {
        const clerkUser = await call("getUser", (c) => c.users.getUser(id));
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
