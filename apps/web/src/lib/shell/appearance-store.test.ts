import { describe, expect, mock, test } from "bun:test";
import { appearanceSnapshot, createAppearanceStore } from "./appearance-store";

describe("createAppearanceStore", () => {
  test("a new store has no stored appearance", () => {
    expect(createAppearanceStore().get()).toBeNull();
  });

  test("set stores the value and notifies each subscriber once", () => {
    const store = createAppearanceStore();
    const listener = mock(() => {});
    store.subscribe(listener);
    store.set("dark");
    expect(store.get()).toBe("dark");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("an unsubscribed listener is not called", () => {
    const store = createAppearanceStore();
    const listener = mock(() => {});
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.set("light");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("appearanceSnapshot", () => {
  test("falls back to the server value when nothing is stored", () => {
    expect(appearanceSnapshot(null, "system")).toBe("system");
  });

  test("a stored choice beats a stale server prop (System -> Dark, then remount)", () => {
    expect(appearanceSnapshot("dark", "system")).toBe("dark");
  });

  test("a stored Light beats a server Dark", () => {
    expect(appearanceSnapshot("light", "dark")).toBe("light");
  });
});
