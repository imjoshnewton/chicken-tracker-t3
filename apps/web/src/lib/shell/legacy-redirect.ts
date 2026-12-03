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

/**
 * Temporary for this release: browsers cache a 308, so a rollback of History could not take the
 * old URLs back. Move to 308 once History has settled.
 */
export const LEGACY_REDIRECT_STATUS = 307;

/**
 * The redirect target for a request, or null. Only page loads (GET / HEAD) move: a server-action
 * POST from a tab still open on the old page must reach that page, not a redirect.
 */
export function legacyRedirectFor(method: string, pathname: string, search: URLSearchParams): string | null {
  if (method !== "GET" && method !== "HEAD") return null;
  return legacyHistoryRedirect(pathname, search);
}
