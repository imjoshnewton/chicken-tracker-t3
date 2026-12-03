/**
 * The scheduled finisher for account deletion (QStash calls it every 15 minutes):
 *  1. Every account tombstoned more than 15 minutes ago (up to 20 a run) is finished with `finishDeletion`,
 *     the same locked, step-skipping path the app's Retry uses. One account's failure is logged and the loop
 *     moves on; the next run retries.
 *  2. The bucket markers (`account-deletions/{userId}.json`) drive the photo re-sweeps: the first one 15
 *     minutes after the deletion when the immediate sweep didn't finish, then one a day. After a clean sweep
 *     at least 8 days after the deletion the marker is deleted; nothing else ever deletes a marker. Storage
 *     failures are logged and retried by the next run.
 * Each run stops starting new work once its 30 s budget is spent, leaving the last unit started 30 s before the
 * route's 60 s limit.
 */
import type { DeletionCompletion } from "@flocknerd/shared";
import { db as defaultDb } from "@lib/db";
import type { DBOrTx } from "@lib/db/types";
import { photoStore as defaultPhotoStore, type PhotoStore } from "@lib/firebase-admin";
import {
  findStaleTombstones as defaultFindStaleTombstones,
  findUserById,
} from "../data/account.repository";
import { finishDeletion as defaultFinishDeletion, MARKER_PREFIX, markerPath } from "./account.service";

export const TOMBSTONE_GRACE_MS = 15 * 60_000;
export const TOMBSTONES_PER_RUN = 20;
export const FIRST_SWEEP_AFTER_MS = 15 * 60_000;
export const SWEEP_EVERY_MS = 24 * 60 * 60_000;
export const MARKER_KEPT_MS = 8 * 24 * 60 * 60_000;
export const SWEEPS_PER_RUN = 20;
export const RUN_BUDGET_MS = 30_000;

type Marker = { userId: string; prefixes: string[]; deletedAt: string | null; lastSweptAt: string | null };

export type FinisherDeps = {
  db: DBOrTx;
  findStaleTombstones: (dbOrTx: DBOrTx, olderThanIso: string, limit: number) => Promise<string[]>;
  finishDeletion: (userId: string) => Promise<DeletionCompletion>;
  readUser: (userId: string) => Promise<{ id: string } | undefined>;
  photoStore: () => Promise<PhotoStore | null>;
  now: () => Date;
  log: (event: string, detail?: unknown) => void;
};

export type FinisherResult = { finished: number; failed: number; swept: number };

const defaultDeps = (): FinisherDeps => ({
  db: defaultDb,
  findStaleTombstones: defaultFindStaleTombstones,
  finishDeletion: (userId) => defaultFinishDeletion(userId),
  readUser: (userId) => findUserById(defaultDb, userId),
  photoStore: defaultPhotoStore,
  now: () => new Date(),
  log: (event, detail) => console.error(event, detail),
});

/** Only the error's name and message reach the logs: error objects can carry request headers or bodies. */
function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function isMarker(value: unknown): value is Marker {
  const v = value as Partial<Marker> | null;
  return (
    !!v &&
    typeof v === "object" &&
    typeof v.userId === "string" &&
    v.userId.length > 0 &&
    Array.isArray(v.prefixes) &&
    v.prefixes.every((p) => typeof p === "string" && p.length > 0) &&
    (v.deletedAt === null || typeof v.deletedAt === "string") &&
    (v.lastSweptAt === null || typeof v.lastSweptAt === "string")
  );
}

export async function runAccountFinisher(deps: FinisherDeps = defaultDeps()): Promise<FinisherResult> {
  const start = deps.now();
  const startMs = start.getTime();
  const startIso = start.toISOString();
  const result: FinisherResult = { finished: 0, failed: 0, swept: 0 };

  let budgetLogged = false;
  const outOfTime = () => {
    const spent = deps.now().getTime() - startMs >= RUN_BUDGET_MS;
    if (spent && !budgetLogged) {
      budgetLogged = true;
      deps.log("account_finisher_budget_spent", { ...result });
    }
    return spent;
  };

  // 1. Stale tombstones.
  let tombstones: string[] = [];
  try {
    tombstones = await deps.findStaleTombstones(
      deps.db,
      new Date(startMs - TOMBSTONE_GRACE_MS).toISOString(),
      TOMBSTONES_PER_RUN,
    );
  } catch (error) {
    deps.log("account_finisher_lookup_failed", { error: describe(error) });
  }
  for (const userId of tombstones) {
    if (outOfTime()) return result;
    try {
      const completion = await deps.finishDeletion(userId);
      if (completion === "done") {
        result.finished++;
      } else {
        result.failed++;
        deps.log("account_finish_failed", { userId, error: `completion: ${completion}` });
      }
    } catch (error) {
      result.failed++;
      deps.log("account_finish_failed", { userId, error: describe(error) });
    }
  }

  // 2. Photo re-sweeps driven by the markers.
  let store: PhotoStore | null;
  let entries: { path: string; value: unknown }[];
  try {
    store = await deps.photoStore();
    if (!store) {
      deps.log("photo_sweep_skipped", { reason: "no bucket" });
      return result;
    }
    entries = await store.listJson(MARKER_PREFIX);
  } catch (error) {
    deps.log("photo_sweep_failed", { error: describe(error) });
    return result;
  }

  const due: { path: string; marker: Marker & { deletedAt: string }; deletedMs: number; waitingSince: number }[] =
    [];
  for (const entry of entries) {
    if (outOfTime()) return result;
    const value = entry.value;
    if (!isMarker(value) || entry.path !== markerPath(value.userId)) {
      deps.log("photo_marker_invalid", { path: entry.path });
      continue;
    }
    let deletedAt = value.deletedAt;
    if (deletedAt === null) {
      // The deletion either hasn't committed yet (the tombstone pass owns it) or crashed right after the
      // commit, before its sweep could stamp the marker: only a gone user row means the latter.
      try {
        if (await deps.readUser(value.userId)) continue;
        deletedAt = startIso;
        await store.writeJson(entry.path, { ...value, deletedAt });
      } catch (error) {
        deps.log("photo_sweep_failed", { userId: value.userId, error: describe(error) });
        continue;
      }
    }
    const marker = { ...value, deletedAt };
    const deletedMs = Date.parse(deletedAt);
    const sweptMs = marker.lastSweptAt === null ? null : Date.parse(marker.lastSweptAt);
    if (Number.isNaN(deletedMs) || (sweptMs !== null && Number.isNaN(sweptMs))) {
      deps.log("photo_marker_invalid", { path: entry.path });
      continue;
    }
    const isDue =
      sweptMs === null ? startMs - deletedMs >= FIRST_SWEEP_AFTER_MS : startMs - sweptMs >= SWEEP_EVERY_MS;
    if (isDue) due.push({ path: entry.path, marker, deletedMs, waitingSince: sweptMs ?? deletedMs });
  }

  // The longest-waiting first, so a backlog drains across runs.
  due.sort((a, b) => a.waitingSince - b.waitingSince);
  for (const { path, marker, deletedMs } of due.slice(0, SWEEPS_PER_RUN)) {
    if (outOfTime()) return result;
    let clean = true;
    for (const prefix of marker.prefixes) {
      try {
        await store.deletePrefix(prefix);
      } catch (error) {
        clean = false;
        deps.log("photo_sweep_failed", { userId: marker.userId, prefix, error: describe(error) });
      }
    }
    if (!clean) continue;
    try {
      await store.writeJson(path, { ...marker, lastSweptAt: startIso });
    } catch (error) {
      deps.log("photo_sweep_failed", { userId: marker.userId, error: describe(error) });
      continue;
    }
    result.swept++;
    if (startMs - deletedMs >= MARKER_KEPT_MS) {
      try {
        await store.deleteObject(path);
      } catch (error) {
        deps.log("photo_marker_delete_failed", { userId: marker.userId, error: describe(error) });
      }
    }
  }

  return result;
}
