import { msUntilNextLocalMidnight, todayDateOnly, type DateOnly } from "@flocknerd/shared";

export type TodayClock = {
  now(): Date;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
};

export type TodayStore = {
  get(): DateOnly;
  subscribe(fn: () => void): () => void;
  recheck(): void;
};

/**
 * The browser's local calendar day as an external store. While anyone listens it keeps one
 * timer set for just past the next local midnight; `recheck()` (on focus / tab visible) catches
 * a day that changed while timers were throttled or the machine slept.
 */
export function createTodayStore(clock: TodayClock): TodayStore {
  const listeners = new Set<() => void>();
  let timer: unknown = null;
  let last: DateOnly = todayDateOnly(clock.now());

  const get = () => todayDateOnly(clock.now());

  function recheck() {
    const day = get();
    if (day === last) return;
    last = day;
    for (const fn of [...listeners]) fn();
  }

  function arm() {
    timer = clock.setTimeout(() => {
      timer = null;
      recheck();
      if (listeners.size > 0) arm();
    }, msUntilNextLocalMidnight(clock.now()) + 1000);
  }

  return {
    get,
    recheck,
    subscribe(fn) {
      listeners.add(fn);
      if (listeners.size === 1) {
        last = get();
        if (timer === null) arm();
      }
      return () => {
        if (!listeners.delete(fn)) return;
        if (listeners.size === 0 && timer !== null) {
          clock.clearTimeout(timer);
          timer = null;
        }
      };
    },
  };
}

/** The app-wide store on the real clock. */
export const todayStore = createTodayStore({
  now: () => new Date(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof globalThis.setTimeout>),
});
