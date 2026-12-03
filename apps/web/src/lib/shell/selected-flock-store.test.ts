import { describe, expect, mock, test } from "bun:test";
import { createSelectedFlockStore, selectedFlockSnapshot } from "./selected-flock-store";

describe("createSelectedFlockStore", () => {
  test("a new store has no stored selection", () => {
    expect(createSelectedFlockStore().get()).toBeNull();
  });

  test("set stores the id and notifies each subscriber once", () => {
    const store = createSelectedFlockStore();
    const listener = mock(() => {});
    store.subscribe(listener);
    store.set("b");
    expect(store.get()).toBe("b");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("setting the same id again does not notify", () => {
    const store = createSelectedFlockStore();
    store.set("b");
    const listener = mock(() => {});
    store.subscribe(listener);
    store.set("b");
    expect(listener).not.toHaveBeenCalled();
  });

  test("an unsubscribed listener is not called", () => {
    const store = createSelectedFlockStore();
    const listener = mock(() => {});
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.set("a");
    expect(listener).not.toHaveBeenCalled();
  });

  test("clear empties a set store and notifies (two calls in all)", () => {
    const store = createSelectedFlockStore();
    const listener = mock(() => {});
    store.subscribe(listener);
    store.set("a");
    store.clear();
    expect(store.get()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test("clear on an empty store does not notify", () => {
    const store = createSelectedFlockStore();
    const listener = mock(() => {});
    store.subscribe(listener);
    store.clear();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("selectedFlockSnapshot", () => {
  test("falls back to the server (cookie) value when nothing is stored", () => {
    expect(selectedFlockSnapshot(null, "a")).toBe("a");
    expect(selectedFlockSnapshot(null, null)).toBeNull();
  });

  test("a stored selection beats a stale server prop (A -> B on Logs, then remount)", () => {
    expect(selectedFlockSnapshot("b", "a")).toBe("b");
    expect(selectedFlockSnapshot("b", null)).toBe("b");
  });
});
