import { resolveCurrentFlockId } from "@flocknerd/shared";

export type ShellFlock = { id: string; name: string };

/** A flock switch whose navigation started at `fromPathname` + `fromSearch`. */
export type PendingSwitch = { id: string; fromPathname: string; fromSearch: string };

export function toShellFlocks(rows: { id: string; name: string }[]): ShellFlock[] {
  return rows.map(({ id, name }) => ({ id, name }));
}

/**
 * The pending switch's flock, only while its navigation is still in flight from the page it
 * started on. Once the transition settles, or the location changes in any way (completed,
 * interrupted, superseded, or a same-path query replace), the page's own flock applies again.
 */
export function effectivePending(
  pending: PendingSwitch | null,
  location: { pathname: string; search: string },
  transitionPending: boolean,
): string | null {
  if (!pending || !transitionPending) return null;
  if (location.pathname !== pending.fromPathname || location.search !== pending.fromSearch) {
    return null;
  }
  return pending.id;
}

/** First owned of: the pending switch, the route's flock, then selection/default/first. */
export function resolveShellFlockId(input: {
  flocks: { id: string }[];
  pendingId: string | null;
  routeFlockId: string | null;
  selectedId: string | null;
  defaultFlockId: string | null;
}): string | null {
  const { flocks, pendingId, routeFlockId, selectedId, defaultFlockId } = input;
  const owned = (id: string | null): id is string => !!id && flocks.some(f => f.id === id);
  if (owned(pendingId)) return pendingId;
  if (owned(routeFlockId)) return routeFlockId;
  return resolveCurrentFlockId(flocks, defaultFlockId, selectedId);
}

export function shouldWriteFlockCookie(currentId: string | null, cookieFlockId: string | null): boolean {
  return currentId !== null && currentId !== cookieFlockId;
}
