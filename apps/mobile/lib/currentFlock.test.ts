import { describe, expect, it } from "bun:test";
import { createSaveLock, resolveCurrentFlockId } from "./currentFlock";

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
