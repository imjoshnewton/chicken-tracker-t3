import { describe, expect, test } from "bun:test";
import { msUntilNextLocalMidnight } from "@flocknerd/shared";
import { createTodayStore } from "./today-store";

/** A manual clock: timers fire only when `advance` passes them. */
function fakeClock(start: Date) {
  let now = start.getTime();
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void; ms: number }>();
  return {
    timers,
    now: () => new Date(now),
    setTimeout(fn: () => void, ms: number) {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn, ms });
      return id;
    },
    clearTimeout(h: unknown) {
      timers.delete(h as number);
    },
    advance(ms: number) {
      const target = now + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, t]) => t.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = target;
    },
    set(d: Date) {
      now = d.getTime();
    },
  };
}

const lateEvening = () => new Date(2026, 11, 3, 23, 59, 0);

describe("createTodayStore", () => {
  test("get() is the local calendar day", () => {
    const store = createTodayStore(fakeClock(lateEvening()));
    expect(store.get()).toBe("2026-12-03");
  });

  test("one subscriber arms one timer for the next local midnight plus a second", () => {
    const clock = fakeClock(lateEvening());
    const store = createTodayStore(clock);
    expect(clock.timers.size).toBe(0);
    store.subscribe(() => {});
    expect(clock.timers.size).toBe(1);
    const [timer] = [...clock.timers.values()];
    expect(timer!.ms).toBe(msUntilNextLocalMidnight(lateEvening()) + 1000);
  });

  test("passing midnight notifies once and moves the day", () => {
    const clock = fakeClock(lateEvening());
    const store = createTodayStore(clock);
    let calls = 0;
    store.subscribe(() => calls++);
    clock.advance(msUntilNextLocalMidnight(lateEvening()) + 1000);
    expect(calls).toBe(1);
    expect(store.get()).toBe("2026-12-04");
    // Re-armed for the following midnight.
    expect(clock.timers.size).toBe(1);
  });

  test("recheck() on the same day does not notify", () => {
    const clock = fakeClock(lateEvening());
    const store = createTodayStore(clock);
    let calls = 0;
    store.subscribe(() => calls++);
    clock.set(new Date(2026, 11, 3, 23, 59, 30));
    store.recheck();
    expect(calls).toBe(0);
  });

  test("recheck() after the day changed notifies (e.g. a tab woken from sleep)", () => {
    const clock = fakeClock(lateEvening());
    const store = createTodayStore(clock);
    let calls = 0;
    store.subscribe(() => calls++);
    clock.set(new Date(2026, 11, 4, 7, 30, 0));
    store.recheck();
    expect(calls).toBe(1);
    store.recheck();
    expect(calls).toBe(1);
  });

  test("the last unsubscribe clears the timer", () => {
    const clock = fakeClock(lateEvening());
    const store = createTodayStore(clock);
    const a = store.subscribe(() => {});
    const b = store.subscribe(() => {});
    a();
    expect(clock.timers.size).toBe(1);
    b();
    expect(clock.timers.size).toBe(0);
  });

  test("a second subscriber does not arm a second timer", () => {
    const clock = fakeClock(lateEvening());
    const store = createTodayStore(clock);
    store.subscribe(() => {});
    store.subscribe(() => {});
    expect(clock.timers.size).toBe(1);
  });
});
