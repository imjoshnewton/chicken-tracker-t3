import type { DBOrTx } from "@lib/db/types";
import { isTombstoned } from "@lib/db-user";
import { clerkAdmin } from "@lib/clerk-admin";
import {
  findUserByEmail,
  findUserById,
  findUserForDeletion,
  setClerkSlot,
  type UserRow,
} from "../data/account.repository";
import { withUserWriteLock } from "../data/user-lock";

export { isTombstoned };

type IdentitySlot = "clerkId" | "secondaryClerkId";

type SlotRow = { clerkId: string | null; secondaryClerkId: string | null };

/** The first empty Clerk identity slot on a row, primary first; null when both are taken. */
function freeSlot(row: SlotRow): IdentitySlot | null {
  if (!row.clerkId) return "clerkId";
  if (!row.secondaryClerkId) return "secondaryClerkId";
  return null;
}

export type ProvisionDecision<R = UserRow> =
  | { kind: "existing"; row: R }
  | { kind: "link"; row: R; slot: IdentitySlot }
  | { kind: "insert" }
  | { kind: "refuse" };

type ProvisionRow = SlotRow & { deletionRequestedAt?: string | null };

export type ProvisionDeps<R extends ProvisionRow> = {
  findUserForDeletion: (tx: DBOrTx, clerkId: string) => Promise<R | undefined>;
  findUserByEmail: (tx: DBOrTx, email: string) => Promise<R | undefined>;
  clerkUserExists: (clerkId: string) => Promise<boolean>;
};

const defaultProvisionDeps: ProvisionDeps<UserRow> = {
  findUserForDeletion,
  findUserByEmail,
  clerkUserExists: (clerkId) => clerkAdmin.exists(clerkId),
};

/**
 * What signing in with `clerkId` may do to the database. Call it only inside
 * `withClerkIdentityLock(tx, [clerkId])`, so deletion and a second provisioning run can't interleave.
 *  1. A row already holds the Clerk id: `existing`, or `refuse` when it is tombstoned.
 *  2. A row has the email: tombstoned → `refuse`; live but unverified → `refuse` (an insert would collide with
 *     the unique email index); Clerk no longer has the user → `refuse`; otherwise `link` into its first free
 *     slot, or `existing` (no write) when both slots are taken.
 *  3. Clerk no longer has the user (deleted mid-flight) → `refuse`.
 *  4. Otherwise `insert`.
 */
export async function provisionDecision<R extends ProvisionRow = UserRow>(
  tx: DBOrTx,
  clerkId: string,
  email: string | null,
  emailVerified: boolean,
  deps: ProvisionDeps<R> = defaultProvisionDeps as unknown as ProvisionDeps<R>,
): Promise<ProvisionDecision<R>> {
  const byId = await deps.findUserForDeletion(tx, clerkId);
  if (byId) return isTombstoned(byId) ? { kind: "refuse" } : { kind: "existing", row: byId };

  if (email) {
    const byEmail = await deps.findUserByEmail(tx, email);
    if (byEmail) {
      if (isTombstoned(byEmail) || !emailVerified) return { kind: "refuse" };
      // A late webhook (or a stale session) for a deleted account must never attach to the live account that
      // now has its email: the identity has to still exist in Clerk before any email match counts.
      if (!(await deps.clerkUserExists(clerkId))) return { kind: "refuse" };
      const slot = freeSlot(byEmail);
      return slot ? { kind: "link", row: byEmail, slot } : { kind: "existing", row: byEmail };
    }
  }

  if (!(await deps.clerkUserExists(clerkId))) return { kind: "refuse" };
  return { kind: "insert" };
}

export type LinkFields = { email: string | null; image: string | null; name: string | null };

type LinkRow = SlotRow & { name: string | null };

export type LinkDeps<R extends LinkRow> = {
  withUserWriteLock: <T>(dbOrTx: DBOrTx, userId: string, fn: (tx: DBOrTx) => Promise<T>) => Promise<T>;
  findUserById: (tx: DBOrTx, userId: string) => Promise<R | undefined>;
  setClerkSlot: (tx: DBOrTx, userId: string, slot: IdentitySlot, clerkId: string, values: LinkFields) => Promise<R | undefined>;
};

const defaultLinkDeps: LinkDeps<UserRow> = {
  withUserWriteLock: (dbOrTx, userId, fn) => withUserWriteLock(dbOrTx, userId, fn),
  findUserById,
  setClerkSlot,
};

/**
 * Links `clerkId` to the row `rowId` the way sign-in always has: under the user's write lock (FORBIDDEN when
 * the row is gone or tombstoned), re-reads the row; if the Clerk id is already on it, or both slots have been
 * filled since the decision, nothing is written. Otherwise the first free slot gets the Clerk id together
 * with the email, image and name (the row's name when none is given). Returns the row.
 */
export async function linkClerkIdentity<R extends LinkRow = UserRow>(
  tx: DBOrTx,
  rowId: string,
  clerkId: string,
  fields: LinkFields,
  deps: LinkDeps<R> = defaultLinkDeps as unknown as LinkDeps<R>,
): Promise<R> {
  return deps.withUserWriteLock(tx, rowId, async (lockedTx) => {
    const row = await deps.findUserById(lockedTx, rowId);
    // The lock already refused a missing row; a row deleted since would be a broken invariant.
    if (!row) throw new Error(`User ${rowId} vanished under its lock`);
    if (row.clerkId === clerkId || row.secondaryClerkId === clerkId) return row;
    const slot = freeSlot(row);
    if (!slot) return row;
    const linked = await deps.setClerkSlot(lockedTx, rowId, slot, clerkId, {
      ...fields,
      name: fields.name ?? row.name,
    });
    return linked ?? row;
  });
}
