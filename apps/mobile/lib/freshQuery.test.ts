import { describe, expect, it } from "bun:test";
import type { AppRouter } from "@flocknerd/api";
import { QueryClient, QueryObserver } from "@tanstack/query-core";
import { TRPCClientError, type TRPCLink } from "@trpc/client";
import { createTRPCQueryUtils, getQueryKey } from "@trpc/react-query";
import { observable } from "@trpc/server/observable";

import { fetchOnboardingState, requireOnboardingDone, type OnboardingState } from "./freshQuery";
import { trpc } from "./trpc";

function state(needsOnboarding: boolean, unlockedStep = 1): OnboardingState {
  return {
    needsOnboarding,
    unlockedStep,
    flockMissing: false,
    context: {},
    flock: null,
  } as unknown as OnboardingState;
}

type Answer = { data: OnboardingState } | { error: TRPCClientError<AppRouter> };

/** The app's own `trpc.createClient` over a terminating link that answers each `onboarding.getState` from a script. */
function setup(script: Answer[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const paths: string[] = [];
  const link: TRPCLink<AppRouter> = () => ({ op }) =>
    observable((observer) => {
      paths.push(op.path);
      const answer = script.shift();
      queueMicrotask(() => {
        if (!answer) observer.error(TRPCClientError.from(new Error("No scripted answer")));
        else if ("error" in answer) observer.error(answer.error);
        else {
          observer.next({ result: { type: "data", data: answer.data } });
          observer.complete();
        }
      });
      return () => {};
    });
  const client = trpc.createClient({ links: [link] });
  const utils = createTRPCQueryUtils<AppRouter>({ queryClient, client });
  const key = getQueryKey(trpc.onboarding.getState, undefined, "query");
  return { queryClient, utils, paths, key, script };
}

const networkError = () => TRPCClientError.from<AppRouter>(new Error("Network request failed"));

describe("fetchOnboardingState", () => {
  it("rejects when the fetch fails, even with cached data (an observer refetch would resolve with an error)", async () => {
    const s = setup([]);
    s.queryClient.setQueryData(s.key, state(false));

    s.script.push({ error: networkError() });
    await expect(fetchOnboardingState(s.utils)).rejects.toThrow("Network request failed");
    expect(s.paths).toEqual(["onboarding.getState"]);

    // The contrast: a QueryObserver refetch on the same key resolves, with status "error".
    s.script.push({ error: networkError() });
    const observer = new QueryObserver(s.queryClient, { queryKey: s.key, enabled: false, retry: false });
    const off = observer.subscribe(() => {});
    const result = await observer.refetch();
    expect(result.status).toBe("error");
    expect(result.data).toEqual(state(false));
    off();
  });

  it("resolves with data fetched now and writes it to the gate's key", async () => {
    const s = setup([{ data: state(false, 2) }]);
    s.queryClient.setQueryData(s.key, state(true, 1));
    const fresh = await fetchOnboardingState(s.utils);
    expect(fresh).toEqual(state(false, 2));
    expect(s.paths).toEqual(["onboarding.getState"]);
    expect(s.queryClient.getQueryData(s.key)).toEqual(state(false, 2));
  });
});

describe("requireOnboardingDone", () => {
  it("rejects while onboarding is still needed", async () => {
    const s = setup([{ data: state(true, 5) }]);
    await expect(requireOnboardingDone(s.utils)).rejects.toThrow("Onboarding isn't finished yet.");
  });

  it("resolves with the state once onboarding is done", async () => {
    const s = setup([{ data: state(false, 5) }]);
    expect(await requireOnboardingDone(s.utils)).toEqual(state(false, 5));
  });

  it("rejects when the fetch fails", async () => {
    const s = setup([{ error: networkError() }]);
    await expect(requireOnboardingDone(s.utils)).rejects.toThrow("Network request failed");
  });
});
