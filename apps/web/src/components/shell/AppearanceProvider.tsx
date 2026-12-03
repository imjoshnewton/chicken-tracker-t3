"use client";

import type { Appearance } from "@flocknerd/shared";
import { useRouter } from "next/navigation";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { appearanceSnapshot, appearanceStore } from "../../lib/shell/appearance-store";
import { APPEARANCE_COOKIE, writeCookie } from "../../lib/shell/cookies";

type AppearanceContextValue = {
  appearance: Appearance;
  setAppearance(a: Appearance): void;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

/**
 * The shell root. `initial` is the server's reading of the appearance cookie, so the first
 * frame is right without a script; System follows the OS through CSS alone.
 */
export function AppearanceProvider({
  initial,
  children,
}: {
  initial: Appearance;
  children: ReactNode;
}) {
  const router = useRouter();
  const appearance = useSyncExternalStore(
    appearanceStore.subscribe,
    () => appearanceSnapshot(appearanceStore.get(), initial),
    () => initial,
  );

  const setAppearance = (a: Appearance) => {
    // Picking the current choice again needs no cookie write or server refresh.
    if (a === appearance) return;
    appearanceStore.set(a);
    writeCookie(APPEARANCE_COOKIE, a);
    router.refresh();
  };

  return (
    <AppearanceContext.Provider value={{ appearance, setAppearance }}>
      <div data-appearance={appearance} className="min-h-dvh bg-hs-bg font-body text-hs-text">
        {children}
      </div>
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance must be used inside AppearanceProvider");
  return ctx;
}
