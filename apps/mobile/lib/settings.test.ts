import { describe, expect, it } from "bun:test";
import {
  APPEARANCE_OPTIONS,
  PRIVACY_POLICY_URL,
  appVersion,
  appearanceLabel,
  createDefaultFlockChooser,
  createSignOutGate,
  defaultFlockLabel,
  type ChooserState,
  profileInitial,
  profileName,
  signInMethodLabel,
} from "./settings";
import { createSaveLock } from "./currentFlock";

describe("signInMethodLabel", () => {
  it("names Apple and Google", () => {
    expect(signInMethodLabel(["oauth_apple"], "a@b.c")).toBe("Signed in with Apple");
    expect(signInMethodLabel(["google"], "a@b.c")).toBe("Signed in with Google");
    expect(signInMethodLabel(["oauth_google"], null)).toBe("Signed in with Google");
  });
  it("falls back to the email, then a plain label", () => {
    expect(signInMethodLabel([], "a@b.c")).toBe("a@b.c");
    expect(signInMethodLabel([], null)).toBe("Signed in");
    expect(signInMethodLabel(["email_code"], "")).toBe("Signed in");
  });
});

describe("profileName", () => {
  it("prefers full name, then first name, then email", () => {
    expect(profileName({ fullName: "Ann Lee", firstName: "Ann", email: "a@b.c" })).toBe("Ann Lee");
    expect(profileName({ fullName: null, firstName: "Ann", email: "a@b.c" })).toBe("Ann");
    expect(profileName({ fullName: " ", firstName: null, email: "a@b.c" })).toBe("a@b.c");
    expect(profileName({ fullName: null, firstName: null, email: null })).toBe("Your account");
  });
});

describe("profileInitial", () => {
  it("is the upper-case first letter, or ? when blank", () => {
    expect(profileInitial("ann")).toBe("A");
    expect(profileInitial("  bo")).toBe("B");
    expect(profileInitial("")).toBe("?");
    expect(profileInitial("   ")).toBe("?");
  });
});

describe("appearance", () => {
  it("offers System, Light, Dark", () => {
    expect(APPEARANCE_OPTIONS).toEqual([
      { value: "system", label: "System" },
      { value: "light", label: "Light" },
      { value: "dark", label: "Dark" },
    ]);
    expect(appearanceLabel("dark")).toBe("Dark");
    expect(appearanceLabel("system")).toBe("System");
  });
});

describe("defaultFlockLabel", () => {
  const flocks = [{ id: "f1", name: "Backyard" }];
  it("names the default flock, else Not set", () => {
    expect(defaultFlockLabel(flocks, "f1")).toBe("Backyard");
    expect(defaultFlockLabel(flocks, "gone")).toBe("Not set");
    expect(defaultFlockLabel(flocks, null)).toBe("Not set");
    expect(defaultFlockLabel(flocks, undefined)).toBe("Not set");
  });
});

describe("appVersion", () => {
  it("is the version, else a dash", () => {
    expect(appVersion({ version: "1.4.0" })).toBe("1.4.0");
    expect(appVersion({})).toBe("–");
    expect(appVersion(null)).toBe("–");
    expect(appVersion(undefined)).toBe("–");
  });
});

describe("PRIVACY_POLICY_URL", () => {
  it("is unset until a policy page exists", () => {
    expect(PRIVACY_POLICY_URL).toBeNull();
  });
});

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

describe("createDefaultFlockChooser", () => {
  function harness() {
    const sends: { id: string; d: ReturnType<typeof deferred<unknown>> }[] = [];
    const reloads: ReturnType<typeof deferred<boolean>>[] = [];
    const saved: string[] = [];
    const changes: ChooserState[] = [];
    let sendErrors = 0;
    const chooser = createDefaultFlockChooser({
      send: (id) => {
        const d = deferred<unknown>();
        sends.push({ id, d });
        return d.promise;
      },
      reload: () => {
        const d = deferred<boolean>();
        reloads.push(d);
        return d.promise;
      },
      onSaved: (id) => saved.push(id),
      onSendError: () => {
        sendErrors += 1;
      },
      onChange: (st) => changes.push(st),
    });
    return { chooser, sends, reloads, saved, changes, sendErrors: () => sendErrors };
  }

  it("a saved default whose reload fails offers a retry that never re-sends", async () => {
    const h = harness();
    const run = h.chooser.choose("f2");
    expect(h.chooser.state()).toEqual({ kind: "saving", id: "f2" });
    expect(h.chooser.busy()).toBe(true);
    h.sends[0]!.d.resolve(undefined);
    await flush();
    expect(h.chooser.state()).toEqual({ kind: "reloading", id: "f2" });
    expect(h.chooser.busy()).toBe(true);
    h.reloads[0]!.resolve(false);
    await run;
    expect(h.chooser.state()).toEqual({ kind: "reloadFailed", id: "f2" });
    expect(h.chooser.busy()).toBe(false);
    expect(h.saved).toEqual([]);
    expect(h.sends).toHaveLength(1);

    const retry = h.chooser.retryReload();
    expect(h.chooser.state()).toEqual({ kind: "reloading", id: "f2" });
    expect(h.reloads).toHaveLength(2);
    h.reloads[1]!.resolve(true);
    await retry;
    expect(h.sends).toHaveLength(1);
    expect(h.saved).toEqual(["f2"]);
    expect(h.chooser.state()).toEqual({ kind: "idle" });
  });

  it("a rejected send reports once, goes back to idle and never reloads", async () => {
    const h = harness();
    const run = h.chooser.choose("f2");
    h.sends[0]!.d.reject(new Error("offline"));
    await run;
    expect(h.sendErrors()).toBe(1);
    expect(h.chooser.state()).toEqual({ kind: "idle" });
    expect(h.reloads).toHaveLength(0);
    expect(h.saved).toEqual([]);
  });

  it("a second choose while saving is ignored", async () => {
    const h = harness();
    const run = h.chooser.choose("f2");
    await h.chooser.choose("f3");
    expect(h.sends.map((x) => x.id)).toEqual(["f2"]);
    h.sends[0]!.d.resolve(undefined);
    await flush();
    await h.chooser.choose("f3");
    expect(h.sends).toHaveLength(1);
    h.reloads[0]!.resolve(true);
    await run;
    expect(h.saved).toEqual(["f2"]);
  });

  it("retryReload does nothing unless the reload failed", async () => {
    const h = harness();
    await h.chooser.retryReload();
    expect(h.reloads).toHaveLength(0);
    expect(h.chooser.state()).toEqual({ kind: "idle" });
  });

  it("reopening after a failed reload starts clean", async () => {
    const h = harness();
    const run = h.chooser.choose("f2");
    h.sends[0]!.d.resolve(undefined);
    await flush();
    h.reloads[0]!.resolve(false);
    await run;
    expect(h.chooser.state().kind).toBe("reloadFailed");
    h.chooser.reset();
    expect(h.chooser.state()).toEqual({ kind: "idle" });
    const next = h.chooser.choose("f3");
    expect(h.sends.map((x) => x.id)).toEqual(["f2", "f3"]);
    h.sends[1]!.d.resolve(undefined);
    await flush();
    h.reloads[1]!.resolve(true);
    await next;
    expect(h.saved).toEqual(["f3"]);
  });

  it("a run from before a reset settling later calls nothing", async () => {
    const h = harness();
    const old = h.chooser.choose("f2");
    h.chooser.reset();
    const changesAtReset = h.changes.length;
    const next = h.chooser.choose("f3");
    const newRunChanges = h.changes.slice(changesAtReset);
    expect(newRunChanges).toEqual([{ kind: "saving", id: "f3" }]);

    // The old send and (would-be) reload settle while the new run is still saving.
    h.sends[0]!.d.resolve(undefined);
    await old;
    expect(h.reloads).toHaveLength(0);
    expect(h.changes.slice(changesAtReset)).toEqual([{ kind: "saving", id: "f3" }]);
    expect(h.chooser.state()).toEqual({ kind: "saving", id: "f3" });

    h.sends[1]!.d.resolve(undefined);
    await flush();
    h.reloads[0]!.resolve(true);
    await next;
    expect(h.saved).toEqual(["f3"]);
    expect(h.changes.some((c) => "id" in c && c.id === "f2" && c.kind !== "saving")).toBe(false);
  });

  it("a stale reload and a stale send error are ignored too", async () => {
    const h = harness();
    const a = h.chooser.choose("f2");
    h.sends[0]!.d.resolve(undefined);
    await flush();
    h.chooser.reset();
    h.reloads[0]!.resolve(true);
    await a;
    expect(h.saved).toEqual([]);
    expect(h.chooser.state()).toEqual({ kind: "idle" });

    const b = h.chooser.choose("f3");
    h.chooser.reset();
    h.sends[1]!.d.reject(new Error("offline"));
    await b;
    expect(h.sendErrors()).toBe(0);
    expect(h.chooser.state()).toEqual({ kind: "idle" });
  });
});

describe("createSignOutGate", () => {
  function harness(init: { busy?: boolean; signOut?: () => Promise<void>; flushChores?: () => void } = {}) {
    const s = { busy: init.busy ?? false, failures: 0 };
    const log: string[] = [];
    const waits: boolean[] = [];
    const gate = createSignOutGate({
      busy: () => s.busy,
      failures: () => s.failures,
      flushChores: () => {
        log.push("flush");
        init.flushChores?.();
      },
      signOut: () => {
        log.push("signOut");
        return init.signOut ? init.signOut() : Promise.resolve();
      },
      afterSignOut: () => log.push("after"),
      onBlocked: () => log.push("blocked"),
      onChange: (w) => waits.push(w),
    });
    const count = (what: string) => log.filter((l) => l === what).length;
    return { gate, s, log, waits, count };
  }

  it("waits for a Today save in flight, then signs out exactly once", async () => {
    const h = harness({ busy: true });
    await h.gate.request();
    expect(h.count("flush")).toBe(1);
    expect(h.count("signOut")).toBe(0);
    expect(h.gate.waiting()).toBe(true);

    await h.gate.request();
    expect(h.count("flush")).toBe(1);
    expect(h.count("signOut")).toBe(0);

    await h.gate.changed();
    expect(h.count("signOut")).toBe(0);
    expect(h.gate.waiting()).toBe(true);

    h.s.busy = false;
    await h.gate.changed();
    await h.gate.changed();
    expect(h.count("signOut")).toBe(1);
    expect(h.count("after")).toBe(1);
    expect(h.log).toEqual(["flush", "signOut", "after"]);
    expect(h.gate.waiting()).toBe(false);
    expect(h.waits).toEqual([true, false]);
  });

  it("signs out at once when nothing is in flight", async () => {
    const h = harness();
    await h.gate.request();
    expect(h.log).toEqual(["flush", "signOut", "after"]);
    expect(h.gate.waiting()).toBe(false);
  });

  it("a failed sign out never clears the cache and goes back to idle", async () => {
    const h = harness({ signOut: () => Promise.reject(new Error("offline")) });
    await h.gate.request();
    expect(h.count("signOut")).toBe(1);
    expect(h.count("after")).toBe(0);
    expect(h.gate.waiting()).toBe(false);
  });

  it("a sign-out request while signing out is ignored", async () => {
    const d = deferred<void>();
    const h = harness({ signOut: () => d.promise });
    const first = h.gate.request();
    await h.gate.request();
    expect(h.count("signOut")).toBe(1);
    expect(h.count("flush")).toBe(1);
    d.resolve();
    await first;
    expect(h.count("after")).toBe(1);
  });

  it("a failed egg save it waited on blocks the sign out", async () => {
    const h = harness({ busy: true });
    await h.gate.request();
    expect(h.gate.waiting()).toBe(true);
    h.s.failures = 1; // the save released "failed"
    h.s.busy = false;
    await h.gate.changed();
    expect(h.count("blocked")).toBe(1);
    expect(h.count("signOut")).toBe(0);
    expect(h.count("after")).toBe(0);
    expect(h.gate.waiting()).toBe(false);

    await h.gate.changed();
    expect(h.count("blocked")).toBe(1);

    await h.gate.request();
    expect(h.count("signOut")).toBe(1);
    expect(h.count("after")).toBe(1);
    expect(h.count("blocked")).toBe(1);
  });

  it("a chore completion that fails after the flush blocks the sign out", async () => {
    let h!: ReturnType<typeof harness>;
    h = harness({
      flushChores: () => {
        h.s.busy = true; // the flushed completion is now in flight
      },
    });
    await h.gate.request();
    expect(h.gate.waiting()).toBe(true);
    expect(h.count("signOut")).toBe(0);
    h.s.failures += 1; // released "failed", pending entry dropped
    h.s.busy = false;
    await h.gate.changed();
    expect(h.count("blocked")).toBe(1);
    expect(h.count("signOut")).toBe(0);
    expect(h.count("after")).toBe(0);
    expect(h.gate.waiting()).toBe(false);
  });

  it("a failure that lands synchronously during the flush blocks too", async () => {
    let h!: ReturnType<typeof harness>;
    h = harness({
      flushChores: () => {
        h.s.failures += 1;
      },
    });
    await h.gate.request();
    expect(h.count("blocked")).toBe(1);
    expect(h.count("signOut")).toBe(0);
    expect(h.gate.waiting()).toBe(false);
  });

  it("a failure from before the request does not block", async () => {
    const h = harness();
    h.s.failures = 3;
    await h.gate.request();
    expect(h.count("signOut")).toBe(1);
    expect(h.count("blocked")).toBe(0);
  });
});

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
