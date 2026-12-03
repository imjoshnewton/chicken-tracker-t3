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
import { FLOCK_COOKIE, writeCookie } from "../../lib/shell/cookies";
import {
  effectivePending,
  resolveShellFlockId,
  shouldWriteFlockCookie,
  type PendingSwitch,
  type ShellFlock,
} from "../../lib/shell/current-flock";
import { flockIdFromPath } from "../../lib/shell/nav";
import { selectedFlockSnapshot, selectedFlockStore } from "../../lib/shell/selected-flock-store";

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
  const [cookieValue, setCookieValue] = useState<string | null>(initialCookieFlockId);

  const pendingId = effectivePending(pending, { pathname, search }, isPending);
  const currentId = resolveShellFlockId({
    flocks,
    pendingId,
    routeFlockId: flockIdFromPath(pathname),
    selectedId,
    defaultFlockId,
  });

  useEffect(() => {
    if (pending && pendingId === null) setPending(null);
  }, [pending, pendingId]);

  useEffect(() => {
    if (currentId !== null && shouldWriteFlockCookie(currentId, cookieValue)) {
      writeCookie(FLOCK_COOKIE, currentId);
      setCookieValue(currentId);
      selectedFlockStore.set(currentId);
    }
  }, [currentId, cookieValue]);

  const select = useCallback(
    (id: string, href: string | null) => {
      selectedFlockStore.set(id);
      writeCookie(FLOCK_COOKIE, id);
      setCookieValue(id);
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
