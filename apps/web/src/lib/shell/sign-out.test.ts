import { afterEach, describe, expect, test } from "bun:test";
import { signOutClearingSelection, type SelectionSnapshot } from "./sign-out";
import { signOutLatch } from "./sign-out-latch";

afterEach(() => signOutLatch.release());

/** A fake selection (the store and the fn-flock cookie) and a log of what happened, in order. */
function fakeSelection(initial: SelectionSnapshot) {
  const state = { ...initial };
  const log: string[] = [];
  return {
    state,
    log,
    selection: {
      snapshot: (): SelectionSnapshot => {
        log.push(`snapshot latch=${signOutLatch.engaged()}`);
        return { ...state };
      },
      clear: () => {
        log.push("clear");
        state.store = null;
        state.cookie = null;
      },
      restore: (s: SelectionSnapshot) => {
        log.push("restore");
        if (s.cookie !== null) state.cookie = s.cookie;
        if (s.store !== null) state.store = s.store;
      },
    },
  };
}

describe("signOutClearingSelection", () => {
  test("latches, clears, signs out; success keeps the latch engaged and the selection cleared", async () => {
    const f = fakeSelection({ store: "a", cookie: "a" });
    await signOutClearingSelection(async () => {
      f.log.push(`signOut store=${f.state.store} cookie=${f.state.cookie}`);
    }, f.selection);
    expect(f.log).toEqual(["snapshot latch=true", "clear", "signOut store=null cookie=null"]);
    expect(signOutLatch.engaged()).toBe(true);
    expect(f.state).toEqual({ store: null, cookie: null });
  });

  test("a failed sign out restores the selection, releases the latch and rethrows", async () => {
    const f = fakeSelection({ store: "a", cookie: "b" });
    const boom = new Error("offline");
    let caught: unknown = null;
    try {
      await signOutClearingSelection(async () => {
        throw boom;
      }, f.selection);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(boom);
    expect(f.log).toEqual(["snapshot latch=true", "clear", "restore"]);
    expect(f.state).toEqual({ store: "a", cookie: "b" });
    expect(signOutLatch.engaged()).toBe(false);
  });

  test("nothing selected: a failed sign out leaves nothing to restore", async () => {
    const f = fakeSelection({ store: null, cookie: null });
    await signOutClearingSelection(async () => {
      throw new Error("x");
    }, f.selection).catch(() => {});
    expect(f.state).toEqual({ store: null, cookie: null });
    expect(signOutLatch.engaged()).toBe(false);
  });
});
