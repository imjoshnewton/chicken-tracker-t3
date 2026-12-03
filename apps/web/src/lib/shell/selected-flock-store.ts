export type SelectedFlockStore = {
  get(): string | null;
  set(id: string): void;
  /** Back to no selection (sign out); notifies only if one was set. */
  clear(): void;
  subscribe(fn: () => void): () => void;
};

/** The flock selected in this page session; null until one is chosen or resolved on the client. */
export function createSelectedFlockStore(): SelectedFlockStore {
  let value: string | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(id) {
      if (id === value) return;
      value = id;
      for (const fn of [...listeners]) fn();
    },
    clear() {
      if (value === null) return;
      value = null;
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

/**
 * Module singleton: survives shell remounts, so a selection outlives a stale cached server prop.
 * Written only from client effects and event handlers, never during render or on the server.
 */
export const selectedFlockStore = createSelectedFlockStore();

/**
 * A selection made on this page wins over the server-rendered (cookie) value. Ownership is
 * checked later by resolveShellFlockId, so an id no longer owned falls through there.
 */
export function selectedFlockSnapshot(stored: string | null, server: string | null): string | null {
  return stored ?? server;
}
