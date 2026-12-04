/**
 * The legacy exporter's month summaries live at `summary-images/{flockId}{month}{year}.png`: keyed by flock, not
 * by user. Once a flock row is gone nothing maps them back to an account, so a flock deletion first records its
 * prefix under the owner (`flock-deletions/{userId}/{flockId}.json`). The flock delete sweeps the prefix and then
 * drops the record; a record left behind by a failed sweep is picked up by the account deletion marker.
 */

/** Every summary image of the flock. Flock ids are fixed-length cuids, so this matches only that flock's. */
export const summaryImagePrefix = (flockId: string) => `summary-images/${flockId}`;

/** Where the records of a user's deleted flocks live. */
export const flockDeletionRecordPrefix = (userId: string) => `flock-deletions/${userId}/`;

export const flockDeletionRecordPath = (userId: string, flockId: string) =>
  `${flockDeletionRecordPrefix(userId)}${flockId}.json`;

/** What a flock deletion records about the objects it leaves behind until they are swept. */
export type FlockDeletionRecord = { userId: string; flockId: string; prefixes: string[] };

/** The summary-image prefixes a stored record names, when it is a valid record of this user's. */
export function recordedSummaryPrefixes(value: unknown, userId: string): string[] {
  const v = value as Partial<FlockDeletionRecord> | null;
  if (!v || typeof v !== "object" || v.userId !== userId || !Array.isArray(v.prefixes)) return [];
  return v.prefixes.filter(
    (p): p is string => typeof p === "string" && p.startsWith("summary-images/") && p.length > "summary-images/".length,
  );
}
