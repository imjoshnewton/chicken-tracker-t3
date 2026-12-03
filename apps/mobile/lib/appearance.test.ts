import { describe, expect, it } from "bun:test";
import { createAppearanceController, parseAppearance, resolveScheme } from "./appearance";

describe("parseAppearance", () => {
  it("keeps valid values", () => {
    for (const v of ["system", "light", "dark"] as const) expect(parseAppearance(v)).toBe(v);
  });
  it("falls back to system for missing or unknown values", () => {
    for (const v of [null, undefined, "", "Dark", "auto", "{}"]) expect(parseAppearance(v)).toBe("system");
  });
});

describe("resolveScheme", () => {
  it("follows the OS for system", () => {
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", "light")).toBe("light");
  });
  it("treats an unknown OS scheme as light", () => {
    expect(resolveScheme("system", null)).toBe("light");
    expect(resolveScheme("system", undefined)).toBe("light");
  });
  it("an explicit choice wins over the OS", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });
});

describe("createAppearanceController", () => {
  const deferred = <T>() => {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  };

  it("applies the saved value when the user has not chosen", async () => {
    const changes: string[] = [];
    const c = createAppearanceController({
      load: async () => "dark",
      save: async () => {},
      onChange: (v) => changes.push(v),
    });
    await c.start();
    expect(c.current()).toBe("dark");
    expect(changes).toEqual(["dark"]);
  });

  it("ignores a late load that resolves after the user chose", async () => {
    const d = deferred<string>();
    const saved: string[] = [];
    const changes: string[] = [];
    const c = createAppearanceController({
      load: () => d.promise,
      save: async (v) => void saved.push(v),
      onChange: (v) => changes.push(v),
    });
    const started = c.start();
    await c.set("dark");
    d.resolve("light");
    await started;
    expect(c.current()).toBe("dark");
    expect(saved).toEqual(["dark"]);
    expect(changes).toEqual(["dark"]);
  });

  it("keeps the choice and does not throw when save rejects", async () => {
    const c = createAppearanceController({
      load: async () => null,
      save: async () => {
        throw new Error("disk full");
      },
      onChange: () => {},
    });
    await c.set("light");
    expect(c.current()).toBe("light");
  });

  it("survives a failing load", async () => {
    const c = createAppearanceController({
      load: async () => {
        throw new Error("nope");
      },
      save: async () => {},
      onChange: () => {},
    });
    await c.start();
    expect(c.current()).toBe("system");
  });
});
