import { describe, expect, it } from "bun:test";
import {
  APPLE_ID_MISMATCH,
  APPLE_REVOKE_FAILED,
  DELETE_ACCOUNT_FAILED,
  type AppleRevocation,
  type DeletionCompletion,
} from "@flocknerd/shared";

import { authRoute, createDeletedMark, finishDeletedAccount, type DeletedNotice } from "./accountDeleted";
import {
  DELETE_FALLBACK_MESSAGE,
  DELETE_UNFINISHED_MESSAGE,
  appleCodeFor,
  createDeleteAccountFlow,
  deleteAccountError,
  hasAppleSignIn,
  resumeDeletion,
  resumeErrorKind,
  type AppleCode,
} from "./deleteAccount";

type Result = { revocation: AppleRevocation | null; completion: DeletionCompletion };

const OK: Result = { revocation: "not-apple", completion: "done" };

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(over: Partial<Parameters<typeof createDeleteAccountFlow>[0]> = {}) {
  const log = {
    sent: [] as (string | undefined)[],
    finished: [] as Result[],
    errors: [] as unknown[],
    unfinished: [] as unknown[],
    deleting: [] as boolean[],
    appleCalls: 0,
    resumed: 0,
  };
  const codes: AppleCode[] = [];
  const flow = createDeleteAccountFlow({
    send: async (code) => {
      log.sent.push(code);
      return OK;
    },
    resume: async () => {
      log.resumed += 1;
      return { revocation: null, completion: "done" };
    },
    busy: () => false,
    appleCode: async () => {
      log.appleCalls += 1;
      return codes.shift() ?? { kind: "not-apple" };
    },
    finish: async (r) => {
      log.finished.push(r);
    },
    onError: (e) => {
      log.errors.push(e);
    },
    onUnfinished: (e) => {
      log.unfinished.push(e);
    },
    setDeleting: (b) => {
      log.deleting.push(b);
    },
    ...over,
  });
  return { flow, log, codes };
}

describe("createDeleteAccountFlow guards", () => {
  it("does nothing when the text doesn't match", async () => {
    const { flow, log } = setup();
    expect(await flow.request("DELET")).toBe("mismatch");
    expect(log.sent).toEqual([]);
    expect(log.appleCalls).toBe(0);
    expect(log.deleting).toEqual([]);
  });

  it("is blocked while saves are pending", async () => {
    const { flow, log } = setup({ busy: () => true });
    expect(await flow.request("DELETE")).toBe("blocked");
    expect(log.sent).toEqual([]);
    expect(log.deleting).toEqual([]);
  });

  it("sends once when pressed twice", async () => {
    const gate = deferred<Result>();
    const sent: (string | undefined)[] = [];
    const { flow } = setup({
      send: (code) => {
        sent.push(code);
        return gate.promise;
      },
    });
    const first = flow.request("delete");
    expect(flow.inFlight()).toBe(true);
    expect(await flow.request("DELETE")).toBe("ignored");
    gate.resolve(OK);
    expect(await first).toBe("deleted");
    expect(sent).toHaveLength(1);
  });
});

describe("appleCodeFor", () => {
  const base = {
    appleLinked: true,
    platform: "ios",
    available: async () => true,
    signIn: async () => ({ authorizationCode: "abc" as string | null }),
  };

  it("is not-apple when the account has no Apple sign-in", async () => {
    let asked = false;
    const r = await appleCodeFor({
      ...base,
      appleLinked: false,
      signIn: async () => {
        asked = true;
        return { authorizationCode: "abc" };
      },
    });
    expect(r).toEqual({ kind: "not-apple" });
    expect(asked).toBe(false);
  });

  it("is unavailable on Android", async () => {
    expect(await appleCodeFor({ ...base, platform: "android" })).toEqual({ kind: "unavailable" });
  });

  it("is unavailable when Sign in with Apple isn't available", async () => {
    expect(await appleCodeFor({ ...base, available: async () => false })).toEqual({ kind: "unavailable" });
  });

  it("is unavailable without a code", async () => {
    expect(await appleCodeFor({ ...base, signIn: async () => ({ authorizationCode: null }) })).toEqual({
      kind: "unavailable",
    });
  });

  it("returns the code", async () => {
    expect(await appleCodeFor(base)).toEqual({ kind: "code", code: "abc" });
  });

  it("is cancelled when the person cancels Apple's sheet", async () => {
    const r = await appleCodeFor({
      ...base,
      signIn: async () => {
        throw Object.assign(new Error("canceled"), { code: "ERR_REQUEST_CANCELED" });
      },
    });
    expect(r).toEqual({ kind: "cancelled" });
  });

  it("rethrows any other error", async () => {
    const boom = Object.assign(new Error("boom"), { code: "ERR_REQUEST_FAILED" });
    await expect(
      appleCodeFor({
        ...base,
        signIn: async () => {
          throw boom;
        },
      }),
    ).rejects.toBe(boom);
  });
});

describe("createDeleteAccountFlow", () => {
  it("sends no code for an account without Apple, or when Apple is unavailable", async () => {
    const { flow, log, codes } = setup();
    codes.push({ kind: "not-apple" });
    expect(await flow.request("DELETE")).toBe("deleted");
    const second = setup();
    second.codes.push({ kind: "unavailable" });
    expect(await second.flow.request("DELETE")).toBe("deleted");
    expect(log.sent).toEqual([undefined]);
    expect(second.log.sent).toEqual([undefined]);
  });

  it("sends Apple's code", async () => {
    const { flow, log, codes } = setup();
    codes.push({ kind: "code", code: "abc" });
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.sent).toEqual(["abc"]);
  });

  it("sends nothing when Apple is cancelled", async () => {
    const { flow, log, codes } = setup();
    codes.push({ kind: "cancelled" });
    expect(await flow.request("DELETE")).toBe("cancelled");
    expect(log.sent).toEqual([]);
    expect(log.deleting).toEqual([true, false]);
    expect(log.errors).toEqual([]);
    expect(flow.inFlight()).toBe(false);
  });

  it("fails without sending when asking Apple throws", async () => {
    const boom = new Error("apple");
    const { flow, log } = setup({
      appleCode: async () => {
        throw boom;
      },
    });
    expect(await flow.request("DELETE")).toBe("failed");
    expect(log.sent).toEqual([]);
    expect(log.errors).toEqual([boom]);
    expect(log.deleting).toEqual([true, false]);
    expect(flow.inFlight()).toBe(false);
  });

  it("reports a failed send, and a retry asks Apple for a fresh code", async () => {
    const boom = new Error("server");
    let fail = true;
    const sent: (string | undefined)[] = [];
    const { flow, log, codes } = setup({
      send: async (code) => {
        sent.push(code);
        if (fail) throw boom;
        return OK;
      },
    });
    codes.push({ kind: "code", code: "abc" }, { kind: "code", code: "def" });
    expect(await flow.request("DELETE")).toBe("failed");
    expect(log.errors).toEqual([boom]);
    expect(log.deleting).toEqual([true, false]);
    expect(log.finished).toEqual([]);
    expect(flow.inFlight()).toBe(false);

    fail = false;
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.appleCalls).toBe(2);
    expect(sent).toEqual(["abc", "def"]);
  });

  it("hands the server's result to finish unchanged", async () => {
    const result: Result = { revocation: "manual-required", completion: "scheduled" };
    const { flow, log } = setup({ send: async () => result });
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.finished).toEqual([result]);
    expect(log.finished[0]).toBe(result);
    expect(log.errors).toEqual([]);
  });

  it("is unfinished, not deleted or failed, when finish rejects after the server deleted", async () => {
    const boom = new Error("mark");
    const { flow, log } = setup({
      finish: async () => {
        throw boom;
      },
    });
    expect(flow.serverDeleted()).toBe(false);
    expect(await flow.request("DELETE")).toBe("unfinished");
    expect(log.unfinished).toEqual([boom]);
    expect(log.errors).toEqual([]);
    expect(log.deleting).toEqual([true, false]);
    expect(flow.inFlight()).toBe(false);
    expect(flow.serverDeleted()).toBe(true);
  });

  it("a retry after the server deleted re-runs only the local cleanup with the kept result", async () => {
    const result: Result = { revocation: "manual-required", completion: "done" };
    let failFinish = true;
    const finished: Result[] = [];
    // Saves are pending after the first request, so only a retry that skips the guards gets through.
    let busyCalls = 0;
    const busyFlow = setup({
      send: async (code) => {
        busyFlow.log.sent.push(code);
        return result;
      },
      busy: () => busyCalls++ > 0,
      finish: async (r) => {
        finished.push(r);
        if (failFinish) throw new Error("mark");
      },
    });
    const f = busyFlow.flow;
    expect(await f.request("DELETE")).toBe("unfinished");
    expect(await f.request("DELETE")).toBe("unfinished");
    failFinish = false;
    // Even with saves pending or the text changed, the retry only finishes on the phone.
    expect(await f.request("")).toBe("deleted");
    expect(busyFlow.log.sent).toHaveLength(1);
    expect(busyFlow.log.appleCalls).toBe(1);
    expect(finished).toEqual([result, result, result]);
    expect(finished.every((r) => r === result)).toBe(true);
  });

  it("a retry while finishing is in flight is ignored", async () => {
    const gate = deferred<void>();
    let fail = true;
    const { flow } = setup({
      finish: async () => {
        if (fail) throw new Error("mark");
        return gate.promise;
      },
    });
    expect(await flow.request("DELETE")).toBe("unfinished");
    fail = false;
    const retry = flow.request("DELETE");
    expect(await flow.request("DELETE")).toBe("ignored");
    gate.resolve();
    expect(await retry).toBe("deleted");
  });
});

describe("deleting with a sign out that fails", () => {
  it("keeps the person out of the app while Clerk still reports signed in", async () => {
    let stored: string | null = null;
    const mark = createDeletedMark({
      get: async () => stored,
      set: async (v) => {
        stored = v;
      },
      clear: async () => {
        stored = null;
      },
    });
    const isSignedIn = true; // Clerk's session outlived the deletion.
    const routes: string[] = [];
    let notified = 0;
    const { flow, log } = setup({
      send: async () => ({ revocation: "manual-required", completion: "done" }),
      finish: (r) =>
        finishDeletedAccount(
          { revocation: r.revocation, appleLinked: true },
          {
            mark: (n: DeletedNotice) => mark.mark(n),
            clearQueries: () => {},
            signOut: async () => {
              throw new Error("network");
            },
            toSignIn: () => routes.push("/(auth)/sign-in"),
            notify: () => {
              notified += 1;
              throw new Error("haptics unavailable");
            },
          },
        ),
    });

    const warn = console.warn;
    const warnings: unknown[][] = [];
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
    try {
      expect(await flow.request("DELETE")).toBe("deleted");
    } finally {
      console.warn = warn;
    }
    expect(warnings).toHaveLength(1);
    expect(log.errors).toEqual([]);
    expect(routes).toEqual(["/(auth)/sign-in"]);
    expect(notified).toBe(1);
    expect(stored as string | null).toBe("manual-apple");

    // Root navigation: the mark wins over the session, inside the app and after a relaunch.
    expect(authRoute({ isSignedIn, deleted: mark.isMarked(), inAuthGroup: false })).toBe("toSignIn");
    expect(authRoute({ isSignedIn, deleted: mark.isMarked(), inAuthGroup: true })).toBe("stay");
    const relaunched = createDeletedMark({
      get: async () => stored,
      set: async () => {},
      clear: async () => {},
    });
    await relaunched.load();
    expect(authRoute({ isSignedIn, deleted: relaunched.isMarked(), inAuthGroup: false })).toBe("toSignIn");
  });
});

describe("deleteAccountError", () => {
  it("shows the server's message for the known deletion errors", () => {
    expect(deleteAccountError(new Error(DELETE_ACCOUNT_FAILED))).toEqual({ toast: DELETE_ACCOUNT_FAILED, inline: null });
    expect(deleteAccountError(new Error(APPLE_REVOKE_FAILED))).toEqual({ toast: APPLE_REVOKE_FAILED, inline: null });
  });
  it("also shows a different Apple ID under the button", () => {
    expect(deleteAccountError(new Error(APPLE_ID_MISMATCH))).toEqual({
      toast: APPLE_ID_MISMATCH,
      inline: APPLE_ID_MISMATCH,
    });
  });
  it("falls back for anything else", () => {
    expect(deleteAccountError(new Error("fetch failed"))).toEqual({ toast: DELETE_FALLBACK_MESSAGE, inline: null });
    expect(deleteAccountError("nope")).toEqual({ toast: DELETE_FALLBACK_MESSAGE, inline: null });
    expect(DELETE_FALLBACK_MESSAGE).toBe("Couldn't delete your account. Try again.");
  });
});

describe("hasAppleSignIn", () => {
  it("finds Apple among Clerk's external account providers", () => {
    expect(hasAppleSignIn(["google", "apple"])).toBe(true);
    expect(hasAppleSignIn(["oauth_apple"])).toBe(true);
    expect(hasAppleSignIn(["oauth_google"])).toBe(false);
    expect(hasAppleSignIn([])).toBe(false);
  });
});

describe("deleted on the server, but the mark couldn't be saved", () => {
  it("finishes on the phone without asking the server again, keeping Apple's manual steps", async () => {
    let stored: string | null = null;
    let storageFails = true;
    const mark = createDeletedMark({
      get: async () => stored,
      set: async (v) => {
        if (storageFails) throw new Error("keychain");
        stored = v;
      },
      clear: async () => {
        stored = null;
      },
    });
    const isSignedIn = true;
    const routes: string[] = [];
    const signOuts: number[] = [];
    let serverCalls = 0;
    const { flow, log, codes } = setup({
      send: async (code) => {
        serverCalls += 1;
        log.sent.push(code);
        return { revocation: "manual-required", completion: "done" };
      },
      finish: (r) =>
        finishDeletedAccount(
          { revocation: r.revocation, appleLinked: true },
          {
            mark: (n: DeletedNotice) => mark.mark(n),
            clearQueries: () => {},
            signOut: async () => {
              signOuts.push(1);
            },
            toSignIn: () => routes.push("/(auth)/sign-in"),
            notify: () => {},
          },
        ),
    });
    codes.push({ kind: "code", code: "abc" });

    expect(await flow.request("DELETE")).toBe("unfinished");
    expect(serverCalls).toBe(1);
    expect(log.unfinished).toHaveLength(1);
    expect(log.errors).toEqual([]);
    expect(routes).toEqual([]);
    expect(signOuts).toEqual([]);
    expect(deleteAccountError(log.unfinished[0], { serverDeleted: true })).toEqual({
      toast: DELETE_UNFINISHED_MESSAGE,
      inline: DELETE_UNFINISHED_MESSAGE,
    });

    storageFails = false;
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(serverCalls).toBe(1);
    expect(log.appleCalls).toBe(1);
    expect(stored as string | null).toBe("manual-apple");
    expect(routes).toEqual(["/(auth)/sign-in"]);
    expect(signOuts).toHaveLength(1);
    expect(authRoute({ isSignedIn, deleted: mark.isMarked(), inAuthGroup: false })).toBe("toSignIn");
  });

  it("says the account was deleted", () => {
    expect(DELETE_UNFINISHED_MESSAGE).toBe(
      "Your account was deleted, but FlockNerd couldn't finish signing you out on this phone. Try again.",
    );
    expect(deleteAccountError(new Error(DELETE_ACCOUNT_FAILED), { serverDeleted: true }).toast).toBe(
      DELETE_UNFINISHED_MESSAGE,
    );
  });
});

/** A `TRPCClientError`-shaped error, as the tRPC client rejects with. */
function trpcError(code: string, message = code) {
  return Object.assign(new Error(message), { name: "TRPCClientError", data: { code } });
}

describe("resumeErrorKind", () => {
  it("UNAUTHORIZED is gone, PRECONDITION_FAILED is no deletion, anything else is other", () => {
    expect(resumeErrorKind(trpcError("UNAUTHORIZED"))).toBe("gone");
    expect(resumeErrorKind(trpcError("PRECONDITION_FAILED"))).toBe("noDeletion");
    expect(resumeErrorKind(trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED))).toBe("other");
    expect(resumeErrorKind(new Error("Network request failed"))).toBe("other");
    expect(resumeErrorKind(Object.assign(new Error("x"), { data: { code: "UNAUTHORIZED" } }))).toBe("other");
  });
});

describe("resumeDeletion (the deleting view's Retry)", () => {
  function run(resume: () => Promise<unknown>, finish: () => Promise<void> = async () => {}) {
    const finished: Result[] = [];
    return resumeDeletion({
      resume,
      finish: async (r) => {
        finished.push(r);
        await finish();
      },
    }).then((outcome) => ({ outcome, finished }));
  }

  it("a finished resume leaves as deleted, with revocation null", async () => {
    expect(await run(async () => ({ revocation: null, completion: "done" }))).toEqual({
      outcome: "deleted",
      finished: [{ revocation: null, completion: "done" }],
    });
  });

  it("no row any more (finished elsewhere) or the Clerk user gone counts as deleted", async () => {
    for (const code of ["PRECONDITION_FAILED", "UNAUTHORIZED"]) {
      expect(
        await run(async () => {
          throw trpcError(code);
        }),
      ).toEqual({ outcome: "deleted", finished: [{ revocation: null, completion: "done" }] });
    }
  });

  it("any other failure is failed and nothing finishes", async () => {
    expect(
      await run(async () => {
        throw trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED);
      }),
    ).toEqual({ outcome: "failed", finished: [] });
  });

  it("the mark failing to save is failed (Retry stays)", async () => {
    const { outcome } = await run(
      async () => ({ revocation: null, completion: "done" }),
      async () => {
        throw new Error("keychain");
      },
    );
    expect(outcome).toBe("failed");
  });
});

describe("a retry after the server failed past the tombstone", () => {
  it("DELETE_ACCOUNT_FAILED: the next press resumes, with no Apple prompt", async () => {
    let sends = 0;
    const { flow, log, codes } = setup({
      send: async (code) => {
        log.sent.push(code);
        sends += 1;
        throw trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED);
      },
    });
    codes.push({ kind: "code", code: "apple-1" });
    expect(await flow.request("DELETE")).toBe("failed");
    expect(log.appleCalls).toBe(1);

    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.appleCalls).toBe(1);
    expect(sends).toBe(1);
    expect(log.resumed).toBe(1);
    expect(log.finished).toEqual([{ revocation: null, completion: "done" }]);
  });

  it("the resume finding the Clerk user gone counts as deleted", async () => {
    const { flow, log } = setup({
      send: async () => {
        throw trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED);
      },
      resume: async () => {
        throw trpcError("UNAUTHORIZED");
      },
    });
    await flow.request("DELETE");
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.finished).toEqual([{ revocation: null, completion: "done" }]);
  });

  it("no deletion under way after all (it failed before the tombstone): Apple and the delete run as usual", async () => {
    let sends = 0;
    const { flow, log, codes } = setup({
      send: async (code) => {
        log.sent.push(code);
        sends += 1;
        if (sends === 1) throw trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED);
        return { revocation: "revoked", completion: "done" };
      },
      resume: async () => {
        log.resumed += 1;
        throw trpcError("PRECONDITION_FAILED");
      },
    });
    codes.push({ kind: "code", code: "apple-1" }, { kind: "code", code: "apple-2" });
    await flow.request("DELETE");
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.resumed).toBe(1);
    expect(log.appleCalls).toBe(2);
    expect(log.sent).toEqual(["apple-1", "apple-2"]);
    expect(log.finished).toEqual([{ revocation: "revoked", completion: "done" }]);
  });

  it("the resume failing too: failed, and the press after that resumes again", async () => {
    let resumes = 0;
    const { flow, log } = setup({
      send: async () => {
        throw trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED);
      },
      resume: async () => {
        resumes += 1;
        if (resumes === 1) throw trpcError("INTERNAL_SERVER_ERROR", DELETE_ACCOUNT_FAILED);
        return { revocation: null, completion: "done" };
      },
    });
    await flow.request("DELETE");
    expect(await flow.request("DELETE")).toBe("failed");
    expect(log.errors).toHaveLength(2);
    expect(log.deleting).toEqual([true, false, true, false]);
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.appleCalls).toBe(1);
  });

  it("an Apple failure is not past the tombstone: the next press asks Apple again", async () => {
    let sends = 0;
    const { flow, log } = setup({
      send: async () => {
        sends += 1;
        if (sends === 1) throw trpcError("BAD_GATEWAY", APPLE_REVOKE_FAILED);
        return OK;
      },
    });
    await flow.request("DELETE");
    expect(await flow.request("DELETE")).toBe("deleted");
    expect(log.appleCalls).toBe(2);
    expect(log.resumed).toBe(0);
  });
});
