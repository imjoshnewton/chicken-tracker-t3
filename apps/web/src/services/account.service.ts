/**
 * Deleting an account, in phases that a retry (or the scheduled finisher) can pick up where one stopped:
 *  1. Sign in with Apple is revoked first, with a fresh native authorization code. Any failure stops here,
 *     with nothing written.
 *  2. The user row is tombstoned under its Clerk identity locks and its user lock: from then on every write
 *     and every provisioning run refuses it, and the linked Clerk ids on the row are frozen.
 *  3. The linked Clerk users are deleted (the caller's last), holding the user lock, so two attempts serialize.
 *     A user Clerk no longer has counts as deleted.
 *  4. The bucket cleanup marker is written, naming the upload prefixes, each owned flock's summary images
 *     (the flock ids are only known while the rows exist), the summary images recorded by earlier flock
 *     deletions whose own sweep failed, and those records. Without it the database rows stay (the tombstone
 *     keeps them refused), so the objects can always be found again.
 *  5. One transaction deletes everything the user owns and the user row.
 *  6. The photos under the marker's prefixes are swept; failures are only logged (the finisher retries).
 */
import { TRPCError } from "@trpc/server";
import {
  APPLE_ID_MISMATCH,
  APPLE_REVOKE_FAILED,
  DELETE_ACCOUNT_FAILED,
  type AppleRevocation,
  type DeletionCompletion,
} from "@flocknerd/shared";
import { db } from "@lib/db";
import { isTombstoned } from "@lib/db-user";
import { describeError } from "@lib/describe-error";
import { clerkAdmin as defaultClerkAdmin, type ClerkAdmin } from "@lib/clerk-admin";
import { AppleRevokeError, appleRevoker as defaultAppleRevoker, type AppleRevoker } from "@lib/apple-revoke";
import { photoStore as defaultPhotoStore, type PhotoStore } from "@lib/firebase-admin";
import { flockDeletionRecordPrefix, recordedSummaryPrefixes, summaryImagePrefix } from "@lib/summary-images";
import {
  deleteTombstonedUser,
  findOwnedFlockIds,
  findUserById,
  findUserForDeletion,
  markDeletionRequested,
  userChildDeletes,
} from "../data/account.repository";
import { withClerkIdentityLock, withUserLock } from "../data/user-lock";

/** The parts of a user row deletion reads. */
type AccountRow = {
  id: string;
  clerkId: string | null;
  secondaryClerkId: string | null;
  deletionRequestedAt: string | null;
};

/** What the bucket keeps about a deleted account until its photos are gone. */
export type DeletionMarker = {
  userId: string;
  prefixes: string[];
  deletedAt: string | null;
  lastSweptAt: string | null;
};

export type AccountDeps = {
  clerkAdmin: Pick<ClerkAdmin, "deleteUser" | "appleSubjects">;
  appleRevoker: Pick<AppleRevoker, "revokeCode">;
  photoStore: () => Promise<PhotoStore | null>;
  now: () => Date;
  log: (event: string, detail?: unknown) => void;
  /** Test seam: called before each statement of the final transaction (0-based). */
  onFinalStatement?: (index: number) => void;
};

/** The marker could not be written (no bucket configured, or the write failed). */
export class MarkerError extends Error {
  constructor(cause?: unknown) {
    super("Account deletion marker could not be written", { cause });
    this.name = "MarkerError";
  }
}

export const MARKER_PREFIX = "account-deletions/";
export const markerPath = (userId: string) => `${MARKER_PREFIX}${userId}.json`;

/** The Clerk ids on the row, de-duplicated, empty ones dropped. */
export function linkedIds(row: Pick<AccountRow, "clerkId" | "secondaryClerkId">): string[] {
  return [...new Set([row.clerkId, row.secondaryClerkId].filter((id): id is string => !!id))];
}

/**
 * Where a user's objects can live: uploads under the user id and under each linked Clerk id (the legacy
 * forms), and the legacy exporter's month summaries, `summary-images/{flockId}{month}{year}.png`, for each
 * flock the user owns. Flock ids are fixed-length cuids, so a flock's prefix matches only its own images.
 */
export function prefixes(row: AccountRow, flockIds: readonly string[] = []): string[] {
  return [
    `uploads/${row.id}/`,
    ...linkedIds(row).map((id) => `uploads/${id}/`),
    ...flockIds.filter((id) => id.length > 0).map(summaryImagePrefix),
  ];
}

const failed = (cause?: unknown) =>
  new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: DELETE_ACCOUNT_FAILED, cause });

function isMarker(value: unknown): value is DeletionMarker {
  const v = value as Partial<DeletionMarker> | null;
  return !!v && typeof v === "object" && typeof v.userId === "string" && Array.isArray(v.prefixes);
}

export function createAccountService(deps: AccountDeps) {
  const nowIso = () => deps.now().toISOString();

  /**
   * Revokes Sign in with Apple when the account has it. Nothing is written here; a failure throws:
   * BAD_REQUEST when the code belongs to an Apple ID not linked to the account, BAD_GATEWAY otherwise.
   */
  async function revokeApple(row: AccountRow, code: string | undefined): Promise<AppleRevocation> {
    let subjects: string[];
    try {
      subjects = (await Promise.all(linkedIds(row).map((id) => deps.clerkAdmin.appleSubjects(id)))).flat();
    } catch (cause) {
      deps.log("account_apple_lookup_failed", { error: describeError(cause) });
      throw failed(cause);
    }
    if (subjects.length === 0) return "not-apple";
    if (!code) return "manual-required";
    try {
      const distinct = [...new Set(subjects)];
      const outcome = await deps.appleRevoker.revokeCode(code, distinct);
      // One code revokes one Apple ID: with a second one linked, the person still has to stop using it by hand.
      return outcome === "revoked" && distinct.length === 1 ? "revoked" : "manual-required";
    } catch (cause) {
      if (cause instanceof AppleRevokeError && cause.kind === "mismatch") {
        throw new TRPCError({ code: "BAD_REQUEST", message: APPLE_ID_MISMATCH, cause });
      }
      deps.log("apple_revoke_failed", { error: describeError(cause) });
      throw new TRPCError({ code: "BAD_GATEWAY", message: APPLE_REVOKE_FAILED, cause });
    }
  }

  /** Tombstones the row under its identity locks (sorted) and its user lock. Null when the row is gone. */
  function tombstone(row: AccountRow) {
    return withClerkIdentityLock(db, linkedIds(row), (tx) =>
      withUserLock(tx, row.id, (lockedTx, current) =>
        current ? markDeletionRequested(lockedTx, row.id, nowIso()) : Promise.resolve(null),
      ),
    );
  }

  /**
   * Deletes every Clerk user on the row (the caller's last, so its session keeps working until the end),
   * holding the user lock across the calls: a second attempt waits, then finds them gone ("missing").
   */
  function deleteClerkUsers(userId: string, callerClerkId?: string): Promise<void> {
    return withUserLock(db, userId, async (_tx, row) => {
      if (!row) return;
      const ids = linkedIds(row);
      const ordered = [...ids.filter((id) => id !== callerClerkId), ...ids.filter((id) => id === callerClerkId)];
      for (const id of ordered) await deps.clerkAdmin.deleteUser(id);
    });
  }

  async function readMarker(store: PhotoStore, userId: string): Promise<DeletionMarker | null> {
    const path = markerPath(userId);
    const found = (await store.listJson(path)).find((entry) => entry.path === path);
    return found && isMarker(found.value) ? found.value : null;
  }

  /**
   * Writes (or refreshes) the cleanup marker, keeping an existing marker's fields. Runs while the user row (and
   * so its flocks) still exists; the row is tombstoned, so no flock can be added after the read. Throws
   * `MarkerError`.
   */
  async function writeMarker(row: AccountRow): Promise<DeletionMarker> {
    try {
      const store = await deps.photoStore();
      if (!store) throw new Error("No photo bucket configured");
      const flockIds = await findOwnedFlockIds(db, row.id);
      // Flocks deleted earlier whose own summary sweep failed left a record under the user; it is swept too.
      const records = await store.listJson(flockDeletionRecordPrefix(row.id));
      const recorded = records.flatMap((entry) => recordedSummaryPrefixes(entry.value, row.id));
      const existing = await readMarker(store, row.id);
      const marker: DeletionMarker = {
        userId: row.id,
        prefixes: [
          ...new Set([
            ...(existing?.prefixes ?? []),
            ...prefixes(row, flockIds),
            ...recorded,
            flockDeletionRecordPrefix(row.id),
          ]),
        ],
        deletedAt: existing?.deletedAt ?? null,
        lastSweptAt: existing?.lastSweptAt ?? null,
      };
      await store.writeJson(markerPath(row.id), marker);
      return marker;
    } catch (cause) {
      throw new MarkerError(cause);
    }
  }

  /** Marks the rows deleted (once), deletes every prefix, and records the sweep. Never throws. */
  async function sweepPhotos(marker: DeletionMarker): Promise<void> {
    try {
      const store = await deps.photoStore();
      if (!store) {
        deps.log("photo_sweep_failed", { userId: marker.userId, reason: "no bucket" });
        return;
      }
      const path = markerPath(marker.userId);
      let current = marker;
      if (current.deletedAt === null) {
        current = { ...current, deletedAt: nowIso() };
        await store.writeJson(path, current);
      }
      let swept = true;
      for (const prefix of current.prefixes) {
        try {
          await store.deletePrefix(prefix);
        } catch (cause) {
          swept = false;
          deps.log("photo_sweep_failed", { userId: marker.userId, prefix, error: describeError(cause) });
        }
      }
      if (swept) await store.writeJson(path, { ...current, lastSweptAt: nowIso() });
    } catch (cause) {
      deps.log("photo_sweep_failed", { userId: marker.userId, error: describeError(cause) });
    }
  }

  /**
   * Writes the marker, then deletes everything the user owns and the user row in one transaction under the
   * identity and user locks, then sweeps the photos. False when the row was already gone.
   */
  async function finalDelete(row: AccountRow): Promise<boolean> {
    const marker = await writeMarker(row);
    const deleted = await withClerkIdentityLock(db, linkedIds(row), (tx) =>
      withUserLock(tx, row.id, async (lockedTx, current) => {
        if (!current) return false;
        if (!isTombstoned(current)) throw new Error(`User ${row.id} is not tombstoned`);
        let index = 0;
        for (const statement of userChildDeletes(lockedTx, row.id)) {
          deps.onFinalStatement?.(index++);
          await statement;
        }
        deps.onFinalStatement?.(index);
        await deleteTombstonedUser(lockedTx, row.id);
        return true;
      }),
    );
    if (deleted) await sweepPhotos(marker);
    return deleted;
  }

  /**
   * Finishes a tombstoned account: Clerk users, marker, final transaction, sweep. Each step is skipped when
   * already done. A Clerk failure throws (retry); a marker or transaction failure answers `"scheduled"`.
   */
  async function finishDeletion(userId: string, callerClerkId?: string): Promise<DeletionCompletion> {
    const row = await guarded("account_delete_failed", () => findUserById(db, userId));
    if (!row) {
      // Already deleted (perhaps by a run that stopped right after its commit): sweep what the marker names.
      try {
        const store = await deps.photoStore();
        const marker = store ? await readMarker(store, userId) : null;
        if (marker) await sweepPhotos(marker);
      } catch (cause) {
        deps.log("photo_sweep_failed", { userId, error: describeError(cause) });
      }
      return "done";
    }
    if (!isTombstoned(row)) throw new TRPCError({ code: "PRECONDITION_FAILED" });

    try {
      await deleteClerkUsers(userId, callerClerkId);
    } catch (cause) {
      deps.log("account_clerk_delete_failed", { userId, error: describeError(cause) });
      throw failed(cause);
    }

    try {
      await finalDelete(row);
    } catch (cause) {
      deps.log("account_final_delete_failed", { userId, error: describeError(cause) });
      return "scheduled";
    }
    return "done";
  }

  /** Runs `fn`; a failure other than a TRPCError is logged as `event` and answered `DELETE_ACCOUNT_FAILED`. */
  async function guarded<T>(event: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (cause) {
      if (cause instanceof TRPCError) throw cause;
      deps.log(event, { error: describeError(cause) });
      throw failed(cause);
    }
  }

  /**
   * Deletes the signed-in account. With no row, only the caller's Clerk user is deleted, under its identity
   * lock (a provisioning run either committed first, and the normal phases run, or runs after and refuses);
   * its Sign in with Apple is revoked first, exactly as for an account with a row.
   */
  async function deleteAccount(
    clerkUserId: string,
    opts: { appleAuthorizationCode?: string },
  ): Promise<{ revocation: AppleRevocation | null; completion: DeletionCompletion }> {
    let row: AccountRow | undefined = await guarded("account_delete_failed", () =>
      findUserForDeletion(db, clerkUserId),
    );
    if (!row) {
      const orphan = await guarded("account_delete_failed", () =>
        withClerkIdentityLock(db, [clerkUserId], async (tx) => {
          const found = await findUserForDeletion(tx, clerkUserId);
          if (found) return found;
          // Still no row: Apple first (a failure ends here, nothing deleted), then the Clerk user, both while
          // holding the lock so provisioning can't slip in between.
          const orphanRevocation = await revokeApple(
            { id: "", clerkId: clerkUserId, secondaryClerkId: null, deletionRequestedAt: null },
            opts.appleAuthorizationCode,
          );
          await deps.clerkAdmin.deleteUser(clerkUserId);
          return { revocation: orphanRevocation };
        }),
      );
      if ("revocation" in orphan) return { revocation: orphan.revocation, completion: "done" };
      row = orphan;
    }

    if (isTombstoned(row)) {
      return { revocation: null, completion: await finishDeletion(row.id, clerkUserId) };
    }

    const revocation = await revokeApple(row, opts.appleAuthorizationCode);

    try {
      await tombstone(row);
    } catch (cause) {
      deps.log("account_tombstone_failed", { userId: row.id, error: describeError(cause) });
      throw failed(cause);
    }

    return { revocation, completion: await finishDeletion(row.id, clerkUserId) };
  }

  /** Continues a deletion that was already tombstoned; PRECONDITION_FAILED (no writes) otherwise. */
  async function resumeAccountDeletion(
    clerkUserId: string,
  ): Promise<{ revocation: null; completion: DeletionCompletion }> {
    const row = await guarded("account_delete_failed", () => findUserForDeletion(db, clerkUserId));
    if (!row || !isTombstoned(row)) throw new TRPCError({ code: "PRECONDITION_FAILED" });
    return { revocation: null, completion: await finishDeletion(row.id, clerkUserId) };
  }

  return {
    revokeApple,
    tombstone,
    deleteClerkUsers,
    writeMarker,
    sweepPhotos,
    finalDelete,
    finishDeletion,
    deleteAccount,
    resumeAccountDeletion,
  };
}

const defaultService = createAccountService({
  clerkAdmin: defaultClerkAdmin,
  appleRevoker: defaultAppleRevoker,
  photoStore: defaultPhotoStore,
  now: () => new Date(),
  log: (event, detail) => console.error(event, detail),
});

export const deleteAccount = defaultService.deleteAccount;
export const resumeAccountDeletion = defaultService.resumeAccountDeletion;
export const finishDeletion = defaultService.finishDeletion;
