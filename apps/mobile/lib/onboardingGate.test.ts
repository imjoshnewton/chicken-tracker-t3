import { afterEach, describe, expect, it } from "bun:test";
import { ACCOUNT_DELETION_PENDING, MISSING_ACCOUNT_MESSAGE } from "@flocknerd/shared";
import {
  MutationCache,
  MutationObserver,
  QueryCache,
  QueryClient,
  QueryObserver,
  onlineManager,
  type QueryObserverOptions,
  type QueryObserverResult,
} from "@tanstack/query-core";

import {
  classifyGateError,
  createAuthSignal,
  createGateHold,
  gateRetry,
  gateRetryDelay,
  gateView,
  stayOnOnboarding,
  type GateView,
} from "./onboardingGate";

type State = { needsOnboarding: boolean };

/** A `TRPCClientError`-shaped error: `classifyGateError` reads `name`, `message` and `data.code`. */
function trpcError(code: string, message: string) {
  return Object.assign(new Error(message), { name: "TRPCClientError", data: { code } });
}
const missing = () => trpcError("UNAUTHORIZED", MISSING_ACCOUNT_MESSAGE);
const unauthorized = () => trpcError("UNAUTHORIZED", "UNAUTHORIZED");
const deletionPending = () => trpcError("FORBIDDEN", ACCOUNT_DELETION_PENDING);
const network = () => trpcError("INTERNAL_SERVER_ERROR", "Network request failed");

type Step = State | Error;

/**
 * A real client and gate observer over a scripted `queryFn`. Each call takes the next step (the last one repeats).
 * `views` records each distinct view in order.
 */
function harness(script: Step[], x: { latchedApp?: boolean } = {}) {
  const signal = createAuthSignal();
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: signal.report }),
    mutationCache: new MutationCache({ onError: signal.report }),
  });
  // As QueryClientProvider does: the client follows focus and connectivity.
  client.mount();
  let calls = 0;
  const queryFn = async (): Promise<State> => {
    const step = script[Math.min(calls, script.length - 1)]!;
    calls++;
    if (step instanceof Error) throw step;
    return step;
  };
  const options: QueryObserverOptions<State, Error> = {
    queryKey: ["onboarding.getState"],
    queryFn,
    retry: gateRetry,
    retryDelay: 0,
    staleTime: 0,
  };
  const observer = new QueryObserver<State, Error>(client, options);
  const views: GateView[] = [];
  const latch = { latchedApp: x.latchedApp ?? false };
  const view = (r: QueryObserverResult<State, Error> = observer.getCurrentResult()) =>
    gateView(r, { latchedApp: latch.latchedApp, signal: signal.current() });
  const record = (r: QueryObserverResult<State, Error>) => {
    const v = view(r);
    if (views[views.length - 1] !== v) views.push(v);
  };
  // The first render, as useQuery computes it.
  record(observer.getOptimisticResult({ ...client.defaultQueryOptions(options), _optimisticResults: "optimistic" }));
  const unsubscribe = observer.subscribe(record);
  signal.subscribe(() => record(observer.getCurrentResult()));
  return {
    client,
    signal,
    observer,
    views,
    latch,
    view,
    calls: () => calls,
    setScript(next: Step[]) {
      script = next;
      calls = 0;
    },
    unsubscribe() {
      unsubscribe();
      client.unmount();
    },
  };
}

const settle = async (n = 10) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

async function until(check: () => boolean) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error("timed out");
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("classifyGateError", () => {
  it("reads the tRPC code and message", () => {
    expect(classifyGateError(missing())).toBe("missingAccount");
    expect(classifyGateError(unauthorized())).toBe("signedOut");
    expect(classifyGateError(deletionPending())).toBe("deleting");
    expect(classifyGateError(trpcError("FORBIDDEN", "Nope"))).toBe("other");
    expect(classifyGateError(network())).toBe("other");
    expect(classifyGateError(new Error(MISSING_ACCOUNT_MESSAGE))).toBe("other");
    expect(classifyGateError(null)).toBe("other");
    expect(classifyGateError(undefined)).toBe("other");
  });
});

describe("gateRetry and gateRetryDelay", () => {
  it("retries a missing account five times, a network error once, and never a sign-out or a deletion", () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => gateRetry(n, missing()))).toEqual([true, true, true, true, true, false]);
    expect([0, 1].map((n) => gateRetry(n, network()))).toEqual([true, false]);
    expect(gateRetry(0, unauthorized())).toBe(false);
    expect(gateRetry(0, deletionPending())).toBe(false);
  });

  it("backs off to 8 seconds", () => {
    expect([0, 1, 2, 3, 4].map(gateRetryDelay)).toEqual([1000, 2000, 4000, 8000, 8000]);
  });
});

describe("stayOnOnboarding", () => {
  it("is false only when onboarding isn't needed", () => {
    expect(stayOnOnboarding({ needsOnboarding: false })).toBe(false);
    expect(stayOnOnboarding({ needsOnboarding: true })).toBe(true);
    expect(stayOnOnboarding(undefined)).toBe(true);
  });
});

describe("createAuthSignal", () => {
  it("keeps the first sign-out or deletion until reset, and ignores other errors", () => {
    const s = createAuthSignal();
    let notified = 0;
    const off = s.subscribe(() => notified++);
    s.report(network());
    s.report(missing());
    expect(s.current()).toBeNull();
    s.report(deletionPending());
    s.report(unauthorized());
    expect(s.current()).toBe("deleting");
    expect(notified).toBe(1);
    s.reset();
    expect(s.current()).toBeNull();
    s.report(unauthorized());
    expect(s.current()).toBe("signedOut");
    off();
    s.reset();
    s.report(deletionPending());
    // Unsubscribed: no more calls.
    expect(notified).toBe(2);
  });
});

describe("gateView over a real QueryClient", () => {
  it("a missing account that appears after three tries: loading, then setting up, then onboarding", async () => {
    const h = harness([missing(), missing(), missing(), { needsOnboarding: true }]);
    await until(() => h.observer.getCurrentResult().status === "success");
    expect(h.calls()).toBe(4);
    expect(h.views).toEqual(["loading", "settingUp", "onboarding"]);
    h.unsubscribe();
  });

  it("an account that never appears: the account error after exactly 6 calls", async () => {
    const h = harness([missing()]);
    await until(() => h.observer.getCurrentResult().status === "error");
    await settle();
    expect(h.calls()).toBe(6);
    expect(h.view()).toBe("accountError");
    expect(h.views).toEqual(["loading", "settingUp", "accountError"]);
    h.unsubscribe();
  });

  it("an invalid session is never retried", async () => {
    const h = harness([unauthorized()]);
    await until(() => h.observer.getCurrentResult().status === "error");
    await settle();
    expect(h.calls()).toBe(1);
    expect(h.view()).toBe("signedOut");
    h.unsubscribe();
  });

  it("a deletion in progress shows deleting after one call", async () => {
    const h = harness([deletionPending()]);
    await until(() => h.observer.getCurrentResult().status === "error");
    await settle();
    expect(h.calls()).toBe(1);
    expect(h.view()).toBe("deleting");
    h.unsubscribe();
  });

  it("a network error is retried once, then shows the error", async () => {
    const h = harness([network()]);
    await until(() => h.observer.getCurrentResult().status === "error");
    await settle();
    expect(h.calls()).toBe(2);
    expect(h.view()).toBe("error");
    expect(h.views).toEqual(["loading", "error"]);
    h.unsubscribe();
  });

  it("offline before the first fetch: the offline view, never a spinner; back online, the result", async () => {
    onlineManager.setOnline(false);
    const h = harness([{ needsOnboarding: false }]);
    await settle();
    expect(h.observer.getCurrentResult().fetchStatus).toBe("paused");
    expect(h.view()).toBe("offline");
    expect(h.calls()).toBe(0);
    onlineManager.setOnline(true);
    await until(() => h.observer.getCurrentResult().status === "success");
    expect(h.view()).toBe("app");
    expect(h.views).toEqual(["offline", "loading", "app"]);
    h.unsubscribe();
  });

  it("a latched app stays the app after a later needsOnboarding and after a later network error", async () => {
    const h = harness([{ needsOnboarding: false }]);
    await until(() => h.observer.getCurrentResult().status === "success");
    h.latch.latchedApp = true;
    h.setScript([{ needsOnboarding: true }]);
    await h.observer.refetch();
    expect(h.observer.getCurrentResult().data).toEqual({ needsOnboarding: true });
    expect(h.view()).toBe("app");
    h.setScript([network()]);
    await h.observer.refetch();
    await settle();
    expect(h.observer.getCurrentResult().status).toBe("error");
    expect(h.view()).toBe("app");
    h.unsubscribe();
  });

  it("a latched app with data still cached shows deleting when a refetch finds the deletion", async () => {
    const h = harness([{ needsOnboarding: false }], { latchedApp: true });
    await until(() => h.observer.getCurrentResult().status === "success");
    h.setScript([deletionPending()]);
    await h.observer.refetch();
    await settle();
    expect(h.observer.getCurrentResult().data).toEqual({ needsOnboarding: false });
    expect(h.view()).toBe("deleting");
    h.unsubscribe();
  });

  it("a latched app with data still cached shows signedOut when a refetch is unauthorized", async () => {
    const h = harness([{ needsOnboarding: false }], { latchedApp: true });
    await until(() => h.observer.getCurrentResult().status === "success");
    h.setScript([unauthorized()]);
    await h.observer.refetch();
    await settle();
    expect(h.observer.getCurrentResult().data).toEqual({ needsOnboarding: false });
    expect(h.view()).toBe("signedOut");
    h.unsubscribe();
  });

  it("a deletion found by another query reaches the gate through the cache's onError", async () => {
    const h = harness([{ needsOnboarding: false }], { latchedApp: true });
    await until(() => h.observer.getCurrentResult().status === "success");
    const other = new QueryObserver(h.client, {
      queryKey: ["flocks.getFlocks"],
      queryFn: async () => {
        throw network();
      },
      retry: false,
    });
    const offOther = other.subscribe(() => {});
    await until(() => other.getCurrentResult().status === "error");
    expect(h.view()).toBe("app");

    const second = new QueryObserver(h.client, {
      queryKey: ["stats.getStats"],
      queryFn: async () => {
        throw deletionPending();
      },
      retry: false,
    });
    const offSecond = second.subscribe(() => {});
    await until(() => second.getCurrentResult().status === "error");
    expect(h.signal.current()).toBe("deleting");
    expect(h.view()).toBe("deleting");
    expect(h.views[h.views.length - 1]).toBe("deleting");
    offOther();
    offSecond();
    h.unsubscribe();
  });

  it("a deletion found by a mutation reaches the gate; a mutation's network error doesn't", async () => {
    const h = harness([{ needsOnboarding: false }], { latchedApp: true });
    await until(() => h.observer.getCurrentResult().status === "success");
    const failing = new MutationObserver(h.client, {
      mutationFn: async () => {
        throw network();
      },
    });
    await failing.mutate().catch(() => {});
    expect(h.view()).toBe("app");

    const deleting = new MutationObserver(h.client, {
      mutationFn: async () => {
        throw deletionPending();
      },
    });
    await deleting.mutate().catch(() => {});
    expect(h.signal.current()).toBe("deleting");
    expect(h.view()).toBe("deleting");
    h.unsubscribe();
  });
});

describe("the delete flow's hold on the gate", () => {
  const failedWith = (error: Error) =>
    ({ status: "error", fetchStatus: "idle", data: { needsOnboarding: false }, error, failureReason: error }) as const;

  it("while held, a latched app stays the app through a deletion or sign-out signal and a failed read", () => {
    const q = failedWith(deletionPending());
    expect(gateView(q, { latchedApp: true, signal: "deleting", held: true })).toBe("app");
    expect(gateView(q, { latchedApp: true, signal: "signedOut", held: true })).toBe("app");
    expect(gateView(failedWith(unauthorized()), { latchedApp: true, signal: null, held: true })).toBe("app");
  });

  it("once released, the signal shows again", () => {
    expect(gateView(failedWith(deletionPending()), { latchedApp: true, signal: "deleting", held: false })).toBe(
      "deleting",
    );
  });

  it("a hold never shows the app before it was latched", () => {
    const q = { status: "pending", fetchStatus: "fetching", data: undefined, error: null, failureReason: null } as const;
    expect(gateView(q, { latchedApp: false, signal: null, held: true })).toBe("loading");
  });

  it("createGateHold: held while any holder holds; each release counts once; listeners hear changes", () => {
    const hold = createGateHold();
    let heard = 0;
    const unsubscribe = hold.subscribe(() => heard++);
    expect(hold.held()).toBe(false);
    const a = hold.hold();
    const b = hold.hold();
    expect(hold.held()).toBe(true);
    a();
    a();
    expect(hold.held()).toBe(true);
    b();
    expect(hold.held()).toBe(false);
    expect(heard).toBe(2);
    unsubscribe();
    hold.hold();
    expect(heard).toBe(2);
  });
});
