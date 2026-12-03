"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import { FLOCK_COOKIE, readCookie, writeCookie } from "../../lib/shell/cookies";
import {
  effectivePending,
  reconcileFlockSelection,
  resolveShellFlockId,
  type PendingSwitch,
  type ShellFlock,
} from "../../lib/shell/current-flock";
import { flockIdFromLocation } from "../../lib/shell/nav";
import { selectedFlockSnapshot, selectedFlockStore } from "../../lib/shell/selected-flock-store";
import { reconcileUnlessSigningOut, signOutLatch } from "../../lib/shell/sign-out-latch";

type CurrentFlockContextValue = {
  flocks: ShellFlock[];
  current: ShellFlock | null;
  select(id: string, href: string | null): void;
};

const CurrentFlockContext = createContext<CurrentFlockContextValue | null>(null);

/**
 * The shell's current flock, resolved in render: a pending switch (only while its navigation is
 * in flight from where it started), then the route's flock, then the selection (cookie), the
 * user's default and the first flock. The cookie follows the resolved flock.
 */
export function CurrentFlockProvider({
  flocks,
  defaultFlockId,
  initialCookieFlockId,
  children,
}: {
  flocks: ShellFlock[];
  defaultFlockId: string | null;
  initialCookieFlockId: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams()?.toString() ?? "";
  const search = params ? `?${params}` : "";
  const [isPending, startTransition] = useTransition();

  const selectedId = useSyncExternalStore(
    selectedFlockStore.subscribe,
    () => selectedFlockSnapshot(selectedFlockStore.get(), initialCookieFlockId),
    () => initialCookieFlockId,
  );
  const [pending, setPending] = useState<PendingSwitch | null>(null);

  const pendingId = effectivePending(pending, { pathname, search }, isPending);
  const currentId = resolveShellFlockId({
    flocks,
    pendingId,
    routeFlockId: flockIdFromLocation(pathname, search),
    selectedId,
    defaultFlockId,
  });

  useEffect(() => {
    if (pending && pendingId === null) setPending(null);
  }, [pending, pendingId]);

  // Store and live cookie follow the resolved flock (route flock included), whatever the cached
  // cookie prop says, so leaving a flock page keeps that flock. Not while a sign out clears them.
  useEffect(() => {
    const next = reconcileUnlessSigningOut(
      signOutLatch.engaged(),
      reconcileFlockSelection(currentId, selectedFlockStore.get(), readCookie(FLOCK_COOKIE)),
    );
    if (next.cookie !== null) writeCookie(FLOCK_COOKIE, next.cookie);
    if (next.store !== null) selectedFlockStore.set(next.store);
  }, [currentId, selectedId]);

  const select = useCallback(
    (id: string, href: string | null) => {
      if (signOutLatch.engaged()) return;
      selectedFlockStore.set(id);
      writeCookie(FLOCK_COOKIE, id);
      if (href !== null) {
        setPending({ id, fromPathname: pathname, fromSearch: search });
        startTransition(() => router.push(href));
      }
    },
    [pathname, search, router],
  );

  const value = useMemo<CurrentFlockContextValue>(
    () => ({
      flocks,
      current: flocks.find(f => f.id === currentId) ?? null,
      select,
    }),
    [flocks, currentId, select],
  );

  return <CurrentFlockContext.Provider value={value}>{children}</CurrentFlockContext.Provider>;
}

export function useCurrentFlock(): CurrentFlockContextValue {
  const ctx = useContext(CurrentFlockContext);
  if (!ctx) throw new Error("useCurrentFlock must be used inside CurrentFlockProvider");
  return ctx;
}
