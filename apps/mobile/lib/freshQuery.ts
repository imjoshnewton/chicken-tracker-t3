import type { RouterOutputs } from "@flocknerd/api";

export type OnboardingState = RouterOutputs["onboarding"]["getState"];

/**
 * The part of the tRPC utils the fresh reads use: `trpc.useUtils()` in components, `createTRPCQueryUtils` in tests.
 * Both write to the key the gate's `trpc.onboarding.getState.useQuery` reads.
 */
export type OnboardingUtils = {
  onboarding: {
    getState: {
      fetch(input: undefined, opts: { staleTime: number; retry: boolean }): Promise<OnboardingState>;
    };
  };
};

/**
 * The onboarding state as the server has it now: React Query's `fetchQuery` with nothing stale allowed. It rejects
 * when the read fails (cached data never stands in) and updates what the gate shows when it succeeds.
 */
export function fetchOnboardingState(utils: OnboardingUtils): Promise<OnboardingState> {
  return utils.onboarding.getState.fetch(undefined, { staleTime: 0, retry: false });
}

export const ONBOARDING_NOT_FINISHED = "Onboarding isn't finished yet.";

/** A fresh read that rejects unless onboarding is done. */
export async function requireOnboardingDone(utils: OnboardingUtils): Promise<OnboardingState> {
  const state = await fetchOnboardingState(utils);
  if (state.needsOnboarding) throw new Error(ONBOARDING_NOT_FINISHED);
  return state;
}
