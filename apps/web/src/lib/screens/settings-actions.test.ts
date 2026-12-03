import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createDefaultFlockChooser, createSignOutGate } from "@flocknerd/shared";
import { FLOCK_COOKIE, clearCookie, readCookie, writeCookie } from "../shell/cookies";
import { selectedFlockSnapshot, selectedFlockStore } from "../shell/selected-flock-store";
import { canSaveDefaultFlock, profileSubmission, saveDefaultFlock, signOutDeps, type SelectionSnapshot } from "./settings-actions";

describe("profileSubmission", () => {
  test("trims the name; no photo sends an empty image", () => {
    expect(profileSubmission({ name: "  Josh  " }, null)).toEqual({ ok: true, input: { name: "Josh", image: "" } });
  });

  test("sends the photo URL", () => {
    expect(profileSubmission({ name: "Josh" }, "https://img.clerk.com/a")).toEqual({
      ok: true,
      input: { name: "Josh", image: "https://img.clerk.com/a" },
    });
  });

  test("a blank name is an error", () => {
    expect(profileSubmission({ name: "" }, null)).toEqual({ ok: false, error: "name" });
    expect(profileSubmission({ name: "   " }, null)).toEqual({ ok: false, error: "name" });
  });

  test("over 255 characters is an error", () => {
    expect(profileSubmission({ name: "a".repeat(256) }, null)).toEqual({ ok: false, error: "long" });
    expect(profileSubmission({ name: "a".repeat(255) }, null).ok).toBe(true);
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

type Init = {
  pending?: number;
  failures?: number;
  clerkSignOut?: () => Promise<void>;
  snapshot?: SelectionSnapshot;
};

function harness(init: Init = {}) {
  const s = { pending: init.pending ?? 0, failures: init.failures ?? 0 };
  const log: string[] = [];
  const waits: boolean[] = [];
  const restored: SelectionSnapshot[] = [];
  const snapshot = init.snapshot ?? { store: "B", cookie: "B" };
  const gate = createSignOutGate(
    signOutDeps({
      pendingTicks: () => s.pending,
      completionFailures: () => s.failures,
      flush: () => log.push("flush"),
      engageLatch: () => log.push("engageLatch"),
      releaseLatch: () => log.push("releaseLatch"),
      snapshotSelection: () => {
        log.push("snapshotSelection");
        return snapshot;
      },
      clearSelection: () => log.push("clearSelection"),
      restoreSelection: (snap) => {
        log.push("restoreSelection");
        restored.push(snap);
      },
      clerkSignOut: () => {
        log.push("clerkSignOut");
        return init.clerkSignOut ? init.clerkSignOut() : Promise.resolve();
      },
      hardNavigateHome: () => log.push("hardNavigateHome"),
      onChange: (w) => waits.push(w),
      onBlocked: () => log.push("onBlocked"),
      onError: () => log.push("onError"),
    }),
  );
  const count = (what: string) => log.filter((l) => l === what).length;
  return { gate, s, log, waits, restored, count };
}

const SIGN_OUT = ["engageLatch", "snapshotSelection", "clearSelection", "clerkSignOut", "hardNavigateHome"];

describe("signOutDeps through createSignOutGate", () => {
  test("nothing pending: flushes, latches, snapshots, clears, signs out, then navigates", async () => {
    const h = harness();
    await h.gate.request();
    expect(h.log).toEqual(["flush", ...SIGN_OUT]);
    expect(h.gate.waiting()).toBe(false);
  });

  test("a pending tick: flushes and waits, then signs out once it settles", async () => {
    const h = harness({ pending: 1 });
    await h.gate.request();
    expect(h.log).toEqual(["flush"]);
    expect(h.waits).toEqual([true]);
    expect(h.gate.waiting()).toBe(true);

    h.s.pending = 0;
    await h.gate.changed();
    expect(h.log).toEqual(["flush", ...SIGN_OUT]);
    expect(h.waits).toEqual([true, false]);
  });

  test("a pending tick whose commit fails blocks the sign out and clears nothing", async () => {
    const h = harness({ pending: 1 });
    await h.gate.request();
    h.s.pending = 0;
    h.s.failures = 1;
    await h.gate.changed();
    expect(h.count("onBlocked")).toBe(1);
    for (const step of ["engageLatch", "snapshotSelection", "clearSelection", "clerkSignOut", "hardNavigateHome"]) {
      expect(h.count(step)).toBe(0);
    }
    expect(h.gate.waiting()).toBe(false);
  });

  test("a failure from before the request does not block", async () => {
    const h = harness({ failures: 1 });
    await h.gate.request();
    expect(h.count("onBlocked")).toBe(0);
    expect(h.log).toEqual(["flush", ...SIGN_OUT]);
  });

  test("Clerk failing restores the snapshot, releases the latch and reports, in that order", async () => {
    let fail = true;
    const h = harness({
      snapshot: { store: "B", cookie: "B" },
      clerkSignOut: () => (fail ? Promise.reject(new Error("offline")) : Promise.resolve()),
    });
    await h.gate.request();
    expect(h.log).toEqual([
      "flush",
      "engageLatch",
      "snapshotSelection",
      "clearSelection",
      "clerkSignOut",
      "restoreSelection",
      "releaseLatch",
      "onError",
    ]);
    expect(h.restored).toEqual([{ store: "B", cookie: "B" }]);
    expect(h.count("hardNavigateHome")).toBe(0);
    expect(h.gate.waiting()).toBe(false);

    fail = false;
    await h.gate.request();
    expect(h.count("clerkSignOut")).toBe(2);
    expect(h.count("hardNavigateHome")).toBe(1);
  });
});

describe("restore against the real store and cookie", () => {
  const doc = globalThis as unknown as { document?: { cookie: string } };
  let jar: Map<string, string>;
  let assignments: string[];
  let original: { cookie: string } | undefined;

  beforeEach(() => {
    original = doc.document;
    jar = new Map();
    assignments = [];
    doc.document = {
      get cookie() {
        return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
      },
      set cookie(assignment: string) {
        assignments.push(assignment);
        const [pair, ...attrs] = assignment.split(";").map((p) => p.trim());
        const eq = pair!.indexOf("=");
        const name = pair!.slice(0, eq);
        const value = pair!.slice(eq + 1);
        if (attrs.includes("Max-Age=0")) jar.delete(name);
        else jar.set(name, value);
      },
    };
  });

  afterEach(() => {
    doc.document = original;
    selectedFlockStore.clear();
  });

  test("a rejected sign out puts back the store and the live cookie, not the stale server prop", async () => {
    const serverCookieProp = "A";
    selectedFlockStore.set("B");
    writeCookie(FLOCK_COOKIE, "B");
    const gate = createSignOutGate(
      signOutDeps({
        pendingTicks: () => 0,
        completionFailures: () => 0,
        flush: () => {},
        engageLatch: () => {},
        releaseLatch: () => {},
        snapshotSelection: () => ({ store: selectedFlockStore.get(), cookie: readCookie(FLOCK_COOKIE) }),
        clearSelection: () => {
          clearCookie(FLOCK_COOKIE);
          selectedFlockStore.clear();
        },
        restoreSelection: (snap) => {
          if (snap.cookie !== null) writeCookie(FLOCK_COOKIE, snap.cookie);
          if (snap.store !== null) selectedFlockStore.set(snap.store);
        },
        clerkSignOut: async () => {
          // Mid sign out, the selection is gone.
          expect(selectedFlockStore.get()).toBeNull();
          expect(readCookie(FLOCK_COOKIE)).toBeNull();
          throw new Error("offline");
        },
        hardNavigateHome: () => {
          throw new Error("must not navigate");
        },
        onChange: () => {},
        onBlocked: () => {},
        onError: () => {},
      }),
    );
    await gate.request();

    expect(selectedFlockStore.get()).toBe("B");
    expect(selectedFlockSnapshot(selectedFlockStore.get(), serverCookieProp)).toBe("B");
    expect(readCookie(FLOCK_COOKIE)).toBe("B");
    expect(assignments).toContain("fn-flock=; Path=/; Max-Age=0; SameSite=Lax");
    expect(assignments.at(-1)).toStartWith("fn-flock=B;");
  });
});

describe("default flock: choosing a radio saves nothing, Save sends once", () => {
  function harness() {
    const sends: string[] = [];
    const sendResolvers: (() => void)[] = [];
    const chooser = createDefaultFlockChooser({
      send: (id) => {
        sends.push(id);
        return new Promise<void>((res) => sendResolvers.push(res));
      },
      reload: () => Promise.resolve(true),
      onSaved: () => {},
      onSendError: () => {},
      onChange: () => {},
    });
    return { chooser, sends, sendResolvers };
  }

  test("canSaveDefaultFlock: only a different flock, and not while saving", () => {
    expect(canSaveDefaultFlock("f2", "f1", false)).toBe(true);
    expect(canSaveDefaultFlock("f1", "f1", false)).toBe(false);
    expect(canSaveDefaultFlock(null, "f1", false)).toBe(false);
    expect(canSaveDefaultFlock("f2", null, false)).toBe(true);
    expect(canSaveDefaultFlock("f2", "f1", true)).toBe(false);
  });

  test("moving the selection (arrow keys) sends nothing; Save sends the selection once", async () => {
    const h = harness();
    // Selection changes are local state only: f2, then f3, then f2 again.
    let selected: string | null = "f1";
    for (const id of ["f2", "f3", "f2"]) selected = id;
    expect(h.sends).toEqual([]);

    const first = saveDefaultFlock(h.chooser, selected, "f1");
    const second = saveDefaultFlock(h.chooser, selected, "f1");
    expect(h.sends).toEqual(["f2"]);
    h.sendResolvers[0]!();
    await Promise.all([first, second]);
    expect(h.sends).toEqual(["f2"]);
  });

  test("Save on the current default sends nothing", async () => {
    const h = harness();
    await saveDefaultFlock(h.chooser, "f1", "f1");
    await saveDefaultFlock(h.chooser, null, "f1");
    expect(h.sends).toEqual([]);
  });
});
