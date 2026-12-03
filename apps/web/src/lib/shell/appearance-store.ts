import type { Appearance } from "@flocknerd/shared";

export type AppearanceStore = {
  get(): Appearance | null;
  set(a: Appearance): void;
  subscribe(fn: () => void): () => void;
};

/** The user's choice made in this page session; null until they pick one. */
export function createAppearanceStore(): AppearanceStore {
  let value: Appearance | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(a) {
      value = a;
      for (const fn of [...listeners]) fn();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

/** Module singleton: survives shell remounts, so a choice outlives a stale cached server prop. */
export const appearanceStore = createAppearanceStore();

/** A choice made on this page wins over the server-rendered (cookie) value. */
export function appearanceSnapshot(stored: Appearance | null, server: Appearance): Appearance {
  return stored ?? server;
}
