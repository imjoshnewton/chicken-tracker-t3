import { useRef, useSyncExternalStore } from "react";

import {
  createOnboardingFlow,
  type OnboardingFlow,
  type OnboardingFlowDeps,
  type OnboardingFlowState,
} from "../lib/onboardingFlow";

/**
 * The onboarding flow for one mount of the route: created once and kept above the step content, so a step that
 * remounts (or a gate refetch) never loses a save in progress. The latest `deps` are always the ones called.
 */
export function useOnboardingFlow(deps: OnboardingFlowDeps): { flow: OnboardingFlow; state: OnboardingFlowState } {
  const latest = useRef(deps);
  latest.current = deps;
  const flow = useRef<OnboardingFlow | null>(null);
  if (flow.current === null) {
    flow.current = createOnboardingFlow({
      fetchState: () => latest.current.fetchState(),
      resetFlock: () => latest.current.resetFlock(),
      toast: (m) => latest.current.toast(m),
    });
  }
  const f = flow.current;
  const state = useSyncExternalStore(f.subscribe, f.state, f.state);
  return { flow: f, state };
}
