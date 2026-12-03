// No imports: runs in the Edge middleware.

const LEGACY_HISTORY_PATHS = new Set(["/app/logs", "/app/expenses"]);
const SAFE_FLOCK_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Where an old Logs or Expenses URL goes now: History, keeping a well-formed `flockId` as
 * `?flock=` and dropping everything else (`page`, …). null for any other path. Ownership is not
 * checked here; the shell ignores a flock the user doesn't own.
 */
export function legacyHistoryRedirect(pathname: string, search: URLSearchParams): string | null {
  const trimmed = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (!LEGACY_HISTORY_PATHS.has(trimmed)) return null;
  const flockId = search.get("flockId");
  if (flockId !== null && SAFE_FLOCK_ID.test(flockId)) {
    return `/app/history?flock=${encodeURIComponent(flockId)}`;
  }
  return "/app/history";
}
