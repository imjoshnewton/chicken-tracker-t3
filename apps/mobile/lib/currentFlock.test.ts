import { describe, expect, it } from "bun:test";
import { createSaveLock, currentFlockState, resolveCurrentFlockId } from "./currentFlock";

const a = { id: "a" };
const b = { id: "b" };

describe("resolveCurrentFlockId", () => {
  it("selected wins", () => {
    expect(resolveCurrentFlockId([a, b], "a", "b")).toBe("b");
  });
  it("selected not in list falls to default", () => {
    expect(resolveCurrentFlockId([a, b], "b", "zzz")).toBe("b");
  });
  it("default not in list falls to only, then first", () => {
    expect(resolveCurrentFlockId([a], "zzz", null)).toBe("a");
    expect(resolveCurrentFlockId([a, b], "zzz", null)).toBe("a");
    expect(resolveCurrentFlockId([a, b], null, null)).toBe("a");
    expect(resolveCurrentFlockId([a, b], undefined, "nope")).toBe("a");
  });
  it("empty list is null", () => {
    expect(resolveCurrentFlockId([], "a", "a")).toBeNull();
  });
});

describe("createSaveLock", () => {
  it("stays saving until both overlapping saves release", () => {
    const changes: boolean[] = [];
    const lock = createSaveLock(s => changes.push(s));
    const r1 = lock.begin();
    const r2 = lock.begin();
    expect(lock.saving()).toBe(true);
    r1();
    expect(lock.saving()).toBe(true);
    r2();
    expect(lock.saving()).toBe(false);
    expect(changes).toEqual([true, false]);
  });
  it("a release called twice decrements once", () => {
    const lock = createSaveLock(() => {});
    const r1 = lock.begin();
    lock.begin();
    r1();
    r1();
    expect(lock.saving()).toBe(true);
  });
  it("a failed save still releases via finally", async () => {
    const changes: boolean[] = [];
    const lock = createSaveLock(s => changes.push(s));
    const release = lock.begin();
    await Promise.reject(new Error("x")).catch(() => {}).finally(release);
    expect(lock.saving()).toBe(false);
    expect(changes).toEqual([true, false]);
  });
});

describe("currentFlockState", () => {
  const base = { flocks: [a, b], flocksStatus: "success" as const, defaultFlockId: "b", userStatus: "success" as const, selectedId: null };
  it("flocks success + user pending is null and loading", () => {
    expect(currentFlockState({ ...base, userStatus: "pending", defaultFlockId: undefined })).toEqual({ flockId: null, isLoading: true, error: false });
  });
  it("flocks pending is null and loading", () => {
    expect(currentFlockState({ ...base, flocksStatus: "pending", flocks: [] })).toEqual({ flockId: null, isLoading: true, error: false });
  });
  it("user error is null and error, never flocks[0]", () => {
    expect(currentFlockState({ ...base, userStatus: "error", defaultFlockId: undefined })).toEqual({ flockId: null, isLoading: false, error: true });
  });
  it("flocks error is null and error", () => {
    expect(currentFlockState({ ...base, flocksStatus: "error" })).toEqual({ flockId: null, isLoading: false, error: true });
  });
  it("both success resolves as before", () => {
    expect(currentFlockState(base)).toEqual({ flockId: "b", isLoading: false, error: false });
    expect(currentFlockState({ ...base, selectedId: "a" }).flockId).toBe("a");
    expect(currentFlockState({ ...base, flocks: [] })).toEqual({ flockId: null, isLoading: false, error: false });
  });
  it("a failed background refetch of flocks keeps the data it has", () => {
    expect(currentFlockState({ ...base, flocksStatus: "error", flocksHasData: true })).toEqual({ flockId: "b", isLoading: false, error: false });
  });
  it("a failed background refetch of the user keeps the data it has", () => {
    expect(currentFlockState({ ...base, userStatus: "error", userHasData: true })).toEqual({ flockId: "b", isLoading: false, error: false });
  });
  it("an error with no data is still an error", () => {
    expect(currentFlockState({ ...base, flocksStatus: "error", flocksHasData: false, userHasData: true })).toEqual({ flockId: null, isLoading: false, error: true });
    expect(currentFlockState({ ...base, userStatus: "error", userHasData: false, flocksHasData: true })).toEqual({ flockId: null, isLoading: false, error: true });
  });
});
