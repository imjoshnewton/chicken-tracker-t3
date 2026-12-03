import { describe, expect, it } from "bun:test";
import { createDefaultFlockChooser, createSignOutGate } from "./settings";
import { createSaveLock } from "./currentFlock";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("default flock choice and sign out together", () => {
  function setup(opts: { sendFails?: boolean } = {}) {
    const lock = createSaveLock(() => {});
    const log: string[] = [];
    const sends: ReturnType<typeof deferred<unknown>>[] = [];
    const reloads: ReturnType<typeof deferred<boolean>>[] = [];
    const gate = createSignOutGate({
      busy: () => lock.saving(),
      failures: () => lock.failures(),
      flushChores: () => {},
      signOut: async () => {
        log.push("signOut");
      },
      afterSignOut: () => log.push("after"),
      onBlocked: () => log.push("blocked"),
      onChange: () => {},
    });
    const chooser = createDefaultFlockChooser({
      send: (id) => {
        log.push(`send ${id}`);
        const d = deferred<unknown>();
        sends.push(d);
        return opts.sendFails ? d.promise.then(() => Promise.reject(new Error("offline"))) : d.promise;
      },
      reload: () => {
        const d = deferred<boolean>();
        reloads.push(d);
        return d.promise;
      },
      onSaved: (id) => log.push(`saved ${id} locked=${lock.saving()}`),
      onSendError: () => log.push("sendError"),
      onChange: () => {},
      beginSave: () => lock.begin(),
      blocked: () => gate.active(),
    });
    return { lock, gate, chooser, log, sends, reloads };
  }

  it("once sign out is requested the chooser refuses to save", async () => {
    const h = setup();
    const other = h.lock.begin(); // a Today save keeps the sign out waiting
    await h.gate.request();
    expect(h.gate.active()).toBe(true);
    await h.chooser.choose("f2");
    expect(h.log).toEqual([]);
    expect(h.chooser.state()).toEqual({ kind: "idle" });
    other("ok");
    await h.gate.changed();
    expect(h.log).toEqual(["signOut", "after"]);
  });

  it("a default-flock save in flight holds the sign out until it settles", async () => {
    const h = setup();
    const run = h.chooser.choose("f2");
    expect(h.lock.saving()).toBe(true);
    await h.gate.request();
    expect(h.gate.waiting()).toBe(true);
    expect(h.log).toEqual(["send f2"]);

    h.sends[0]!.resolve(undefined);
    await flush();
    await h.gate.changed();
    expect(h.log).toEqual(["send f2"]); // still reloading
    h.reloads[0]!.resolve(true);
    await run;
    // The lock is released before onSaved, so selecting the flock isn't refused.
    expect(h.log).toEqual(["send f2", "saved f2 locked=false"]);
    await h.gate.changed();
    expect(h.log).toEqual(["send f2", "saved f2 locked=false", "signOut", "after"]);
  });

  it("a failed default-flock save blocks the waiting sign out", async () => {
    const h = setup({ sendFails: true });
    const run = h.chooser.choose("f2");
    await h.gate.request();
    expect(h.gate.waiting()).toBe(true);
    h.sends[0]!.resolve(undefined);
    await run;
    expect(h.lock.failures()).toBe(1);
    expect(h.lock.saving()).toBe(false);
    await h.gate.changed();
    expect(h.log).toEqual(["send f2", "sendError", "blocked"]);
    expect(h.gate.waiting()).toBe(false);
    expect(h.gate.active()).toBe(false);
  });

  it("a saved default whose reload fails releases ok; the retry holds the lock again", async () => {
    const h = setup();
    const run = h.chooser.choose("f2");
    h.sends[0]!.resolve(undefined);
    await flush();
    h.reloads[0]!.resolve(false);
    await run;
    expect(h.lock.saving()).toBe(false);
    expect(h.lock.failures()).toBe(0);
    const retry = h.chooser.retryReload();
    expect(h.lock.saving()).toBe(true);
    h.reloads[1]!.resolve(false);
    await retry;
    expect(h.lock.saving()).toBe(false);
    expect(h.lock.failures()).toBe(0);
  });

  it("a run from before a reset still releases the lock when it settles", async () => {
    const h = setup();
    const run = h.chooser.choose("f2");
    h.chooser.reset();
    expect(h.lock.saving()).toBe(true);
    h.sends[0]!.resolve(undefined);
    await run;
    expect(h.lock.saving()).toBe(false);
    expect(h.reloads).toHaveLength(0);
    expect(h.log).toEqual(["send f2"]);
  });

  it("a stale run whose send fails still counts the failure", async () => {
    const h = setup({ sendFails: true });
    const run = h.chooser.choose("f2");
    h.chooser.reset();
    h.sends[0]!.resolve(undefined);
    await run;
    expect(h.lock.saving()).toBe(false);
    expect(h.lock.failures()).toBe(1);
    expect(h.log).toEqual(["send f2"]);
  });
});
