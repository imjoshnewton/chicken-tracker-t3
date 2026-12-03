import { afterEach, describe, expect, test } from "bun:test";
import { reconcileFlockSelection } from "./current-flock";
import { createSelectedFlockStore, selectedFlockSnapshot } from "./selected-flock-store";
import { reconcileUnlessSigningOut, signOutLatch } from "./sign-out-latch";

afterEach(() => signOutLatch.release());

describe("signOutLatch", () => {
  test("starts released, engages and releases", () => {
    expect(signOutLatch.engaged()).toBe(false);
    signOutLatch.engage();
    expect(signOutLatch.engaged()).toBe(true);
    signOutLatch.release();
    expect(signOutLatch.engaged()).toBe(false);
  });
});

describe("reconcileUnlessSigningOut", () => {
  test("engaged: writes nothing", () => {
    expect(reconcileUnlessSigningOut(true, { cookie: "b", store: "b" })).toEqual({ cookie: null, store: null });
  });

  test("released: passes the reconcile result through", () => {
    expect(reconcileUnlessSigningOut(false, { cookie: "b", store: "c" })).toEqual({ cookie: "b", store: "c" });
    expect(reconcileUnlessSigningOut(false, { cookie: null, store: null })).toEqual({ cookie: null, store: null });
  });

  test("a stale server cookie prop can't write the cleared cookie back while signing out", () => {
    const store = createSelectedFlockStore();
    const initialCookieFlockId = "b";
    store.set("b");
    // Sign out clears the store and the live cookie...
    store.clear();
    let liveCookie: string | null = null;
    // ...but the provider's snapshot falls back to the stale server prop, so it still resolves "b"...
    const selectedId = selectedFlockSnapshot(store.get(), initialCookieFlockId);
    expect(selectedId).toBe("b");
    const next = reconcileFlockSelection(selectedId, store.get(), liveCookie);
    // ...and an unlatched reconcile would write the cookie straight back.
    expect(next.cookie).toBe("b");

    signOutLatch.engage();
    const latched = reconcileUnlessSigningOut(signOutLatch.engaged(), next);
    if (latched.cookie !== null) liveCookie = latched.cookie;
    if (latched.store !== null) store.set(latched.store);
    expect(liveCookie).toBeNull();
    expect(store.get()).toBeNull();
  });
});
