import { describe, expect, it } from "bun:test";

import { createSaveController } from "./saveController";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Input = { title: string };

function stubs(send: (input: Input) => Promise<unknown> = () => Promise.resolve({})) {
  const calls: string[] = [];
  const sent: Input[] = [];
  const releases: (string | undefined)[] = [];
  const saving: boolean[] = [];
  const errors: unknown[] = [];
  const deps = {
    send: (input: Input) => {
      sent.push(input);
      calls.push("send");
      return send(input);
    },
    beginSave: () => {
      calls.push("begin");
      return (outcome?: "ok" | "failed") => {
        releases.push(outcome);
      };
    },
    refresh: () => {
      calls.push("refresh");
      return Promise.resolve();
    },
    onSaved: () => {
      calls.push("saved");
    },
    onError: (e: unknown) => {
      calls.push("error");
      errors.push(e);
    },
    setSaving: (b: boolean) => {
      saving.push(b);
    },
  };
  return { deps, calls, sent, releases, saving, errors };
}

describe("createSaveController", () => {
  it("sends once for two concurrent saves; the second is ignored", async () => {
    const d = deferred<unknown>();
    const s = stubs(() => d.promise);
    const c = createSaveController(s.deps);
    const first = c.save({ title: "a" });
    expect(c.inFlight()).toBe(true);
    expect(await c.save({ title: "b" })).toBe("ignored");
    d.resolve({});
    expect(await first).toBe("saved");
    expect(s.sent).toEqual([{ title: "a" }]);
  });

  it("runs onSaved before refresh", async () => {
    const s = stubs();
    await createSaveController(s.deps).save({ title: "a" });
    expect(s.calls).toEqual(["begin", "send", "saved", "refresh"]);
  });

  it("releases the lock once with ok on success", async () => {
    const s = stubs();
    await createSaveController(s.deps).save({ title: "a" });
    expect(s.releases).toEqual(["ok"]);
  });

  it("releases the lock once with failed on failure", async () => {
    const s = stubs(() => Promise.reject(new Error("x")));
    await createSaveController(s.deps).save({ title: "a" });
    expect(s.releases).toEqual(["failed"]);
  });

  it("sets saving true then false in both outcomes", async () => {
    const ok = stubs();
    await createSaveController(ok.deps).save({ title: "a" });
    expect(ok.saving).toEqual([true, false]);
    const bad = stubs(() => Promise.reject(new Error("x")));
    await createSaveController(bad.deps).save({ title: "a" });
    expect(bad.saving).toEqual([true, false]);
  });

  it("hands the rejection to onError and skips onSaved and refresh", async () => {
    const boom = new Error("network");
    const s = stubs(() => Promise.reject(boom));
    expect(await createSaveController(s.deps).save({ title: "a" })).toBe("failed");
    expect(s.errors).toEqual([boom]);
    expect(s.calls).not.toContain("saved");
    expect(s.calls).not.toContain("refresh");
  });

  it("still resolves saved when the refresh rejects", async () => {
    const s = stubs();
    const c = createSaveController({ ...s.deps, refresh: () => Promise.reject(new Error("r")) });
    expect(await c.save({ title: "a" })).toBe("saved");
    expect(s.releases).toEqual(["ok"]);
    expect(c.inFlight()).toBe(false);
  });

  it("sends a new save after a failure", async () => {
    let fail = true;
    const s = stubs(() => (fail ? Promise.reject(new Error("x")) : Promise.resolve({})));
    const c = createSaveController(s.deps);
    expect(await c.save({ title: "a" })).toBe("failed");
    expect(c.inFlight()).toBe(false);
    fail = false;
    expect(await c.save({ title: "a" })).toBe("saved");
    expect(s.sent).toHaveLength(2);
    expect(s.releases).toEqual(["failed", "ok"]);
  });

  it("holds the lock through the refresh but frees the controller once saved", async () => {
    const r = deferred<void>();
    const s = stubs();
    const c = createSaveController({ ...s.deps, refresh: () => r.promise });
    const pending = c.save({ title: "a" });
    await new Promise((res) => setTimeout(res, 0));
    expect(c.inFlight()).toBe(false);
    expect(s.saving).toEqual([true, false]);
    expect(s.releases).toEqual([]);
    r.resolve();
    await pending;
    expect(s.releases).toEqual(["ok"]);
  });
  it("stays locked until the refresh settles, and writes the confirmed result before onSaved", async () => {
    const r = deferred<void>();
    const s = stubs(() => Promise.resolve({ id: "row" }));
    const locks: boolean[] = [];
    const applied: unknown[] = [];
    const c = createSaveController({
      ...s.deps,
      refresh: () => r.promise,
      applySaved: (result, input) => {
        s.calls.push("apply");
        applied.push([result, input]);
      },
      setLocked: (b) => locks.push(b),
    });
    const pending = c.save({ title: "a" });
    expect(c.locked()).toBe(true);
    await new Promise((res) => setTimeout(res, 0));
    expect(s.calls).toEqual(["begin", "send", "apply", "saved"]);
    expect(applied).toEqual([[{ id: "row" }, { title: "a" }]]);
    expect(c.inFlight()).toBe(false);
    expect(c.locked()).toBe(true);
    r.resolve();
    await pending;
    expect(c.locked()).toBe(false);
    expect(locks).toEqual([true, false]);
  });

  it("unlocks at once after a failure, with nothing applied", async () => {
    const s = stubs(() => Promise.reject(new Error("x")));
    const locks: boolean[] = [];
    const c = createSaveController({
      ...s.deps,
      applySaved: () => {
        s.calls.push("apply");
      },
      setLocked: (b) => locks.push(b),
    });
    await c.save({ title: "a" });
    expect(c.locked()).toBe(false);
    expect(locks).toEqual([true, false]);
    expect(s.calls).not.toContain("apply");
  });
});
