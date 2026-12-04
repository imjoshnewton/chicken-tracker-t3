import { describe, expect, it } from "bun:test";
import {
  DELETED_MARK_KEY,
  DELETED_NOTICE_TEXT,
  authRoute,
  createDeletedMark,
  deletedNotice,
  finishDeletedAccount,
  type DeletedNotice,
} from "./accountDeleted";

function memoryStorage() {
  let value: string | null = null;
  return {
    get: async () => value,
    set: async (v: string) => {
      value = v;
    },
    clear: async () => {
      value = null;
    },
  };
}

describe("authRoute", () => {
  it("a deleted account counts as signed out", () => {
    expect(authRoute({ isSignedIn: true, deleted: true, inAuthGroup: true })).toBe("stay");
    expect(authRoute({ isSignedIn: true, deleted: true, inAuthGroup: false })).toBe("toSignIn");
  });
  it("routes signed-in and signed-out users", () => {
    expect(authRoute({ isSignedIn: true, deleted: false, inAuthGroup: true })).toBe("toApp");
    expect(authRoute({ isSignedIn: false, deleted: false, inAuthGroup: false })).toBe("toSignIn");
    expect(authRoute({ isSignedIn: true, deleted: false, inAuthGroup: false })).toBe("stay");
    expect(authRoute({ isSignedIn: false, deleted: false, inAuthGroup: true })).toBe("stay");
  });
});

describe("createDeletedMark", () => {
  it("persists the notice across instances and clears it", async () => {
    const storage = memoryStorage();
    const a = createDeletedMark(storage);
    expect(a.isMarked()).toBe(false);
    await a.mark("manual-apple");
    expect(a.isMarked()).toBe(true);

    const b = createDeletedMark(storage);
    expect(b.isMarked()).toBe(false);
    expect(await b.load()).toBe("manual-apple");
    expect(b.isMarked()).toBe(true);

    await b.clear();
    expect(b.isMarked()).toBe(false);
    expect(await b.load()).toBeNull();
    expect(await createDeletedMark(storage).load()).toBeNull();
  });

  it("ignores an unknown stored value", async () => {
    const storage = memoryStorage();
    await storage.set("something-else");
    const m = createDeletedMark(storage);
    expect(await m.load()).toBeNull();
    expect(m.isMarked()).toBe(false);
  });

  it("reports changes", async () => {
    const seen: (DeletedNotice | null)[] = [];
    const m = createDeletedMark(memoryStorage(), (n) => seen.push(n));
    await m.load();
    await m.mark("deleted");
    await m.clear();
    expect(seen).toEqual([null, "deleted", null]);
  });

  it("uses the agreed SecureStore key", () => {
    expect(DELETED_MARK_KEY).toBe("flocknerd.accountDeleted");
  });
});

describe("deletedNotice", () => {
  it("maps the Apple revocation outcome", () => {
    expect(deletedNotice({ revocation: "manual-required", appleLinked: true })).toBe("manual-apple");
    expect(deletedNotice({ revocation: "revoked", appleLinked: true })).toBe("deleted");
    expect(deletedNotice({ revocation: "not-apple", appleLinked: false })).toBe("deleted");
    expect(deletedNotice({ revocation: null, appleLinked: true })).toBe("check-apple");
    expect(deletedNotice({ revocation: null, appleLinked: false })).toBe("deleted");
  });

  it("pins the notice copy", () => {
    expect(DELETED_NOTICE_TEXT).toEqual({
      deleted: "Your account was deleted.",
      "manual-apple":
        "Your account was deleted. To finish, open Settings → Apple ID → Sign in with Apple → FlockNerd → Stop Using.",
      "check-apple":
        "Your account was deleted. If FlockNerd is still listed under Settings → Apple ID → Sign in with Apple, tap Stop Using.",
    });
  });
});

describe("finishDeletedAccount", () => {
  function deps(opts: { signOutFails?: boolean; markFails?: boolean; notifyThrows?: boolean } = {}) {
    const log: string[] = [];
    return {
      log,
      deps: {
        mark: async (n: DeletedNotice) => {
          if (opts.markFails) throw new Error("store");
          log.push(`mark:${n}`);
        },
        clearQueries: () => log.push("clearQueries"),
        signOut: async () => {
          log.push("signOut");
          if (opts.signOutFails) throw new Error("offline");
        },
        toSignIn: () => log.push("toSignIn"),
        notify: () => {
          log.push("notify");
          if (opts.notifyThrows) throw new Error("haptics");
        },
      },
    };
  }

  it("marks manual-apple, then clears, signs out, navigates and notifies", async () => {
    const { log, deps: d } = deps();
    await finishDeletedAccount({ revocation: "manual-required", appleLinked: true }, d);
    expect(log).toEqual(["mark:manual-apple", "clearQueries", "signOut", "toSignIn", "notify"]);
  });

  it("still navigates and notifies when signOut rejects", async () => {
    const { log, deps: d } = deps({ signOutFails: true });
    await finishDeletedAccount({ revocation: "revoked", appleLinked: true }, d);
    expect(log).toEqual(["mark:deleted", "clearQueries", "signOut", "toSignIn", "notify"]);
  });

  it("rejects without navigating when the mark can't be stored", async () => {
    const { log, deps: d } = deps({ markFails: true });
    await expect(finishDeletedAccount({ revocation: null, appleLinked: false }, d)).rejects.toThrow("store");
    expect(log).not.toContain("toSignIn");
    expect(log).not.toContain("signOut");
  });

  it("resolves when notify throws", async () => {
    const { log, deps: d } = deps({ notifyThrows: true });
    await finishDeletedAccount({ revocation: null, appleLinked: true }, d);
    expect(log).toEqual(["mark:check-apple", "clearQueries", "signOut", "toSignIn", "notify"]);
  });

  it("resolves when notify rejects asynchronously", async () => {
    const { deps: d } = deps();
    await finishDeletedAccount(
      { revocation: null, appleLinked: false },
      { ...d, notify: () => Promise.reject(new Error("later")) as unknown as void },
    );
  });
});
