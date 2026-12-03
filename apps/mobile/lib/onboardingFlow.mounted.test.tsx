import { describe, expect, it } from "bun:test";
import { STEP_TRANSITION_FAILED } from "@flocknerd/shared";
import { act, createElement, useEffect, type ReactElement } from "react";

import { useOnboardingFlow } from "../hooks/useOnboardingFlow";
import type { FlowReadState } from "./onboardingFlow";

// react-test-renderer 19 ships no types: only `create` and the parts of its result used here.
type TestInstance = { props: Record<string, unknown>; findAll(p: (i: TestInstance) => boolean): TestInstance[] };
type Renderer = { root: TestInstance; update(el: ReactElement): void; unmount(): void };
const { create } = require("react-test-renderer") as { create(el: ReactElement): Renderer };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Deps = Parameters<typeof useOnboardingFlow>[0];

/** The route's shape: step content while the flow holds it, else the gate's view when the gate says so. */
function TestRoute({
  deps,
  initial,
  showGate,
  stepKey,
  send,
}: {
  deps: Deps;
  initial: FlowReadState;
  showGate: boolean;
  stepKey: string;
  send: () => Promise<{ unlockedStep: number }>;
}) {
  const { flow, state } = useOnboardingFlow(deps);
  useEffect(() => {
    if (!flow.state().nav) flow.load(initial);
  }, [flow, initial]);

  if (!state.holdContent && showGate) return createElement("gate");
  if (!state.nav) return createElement("gate");
  return createElement("step", {
    key: stepKey,
    screen: state.nav.screenStep,
    error: state.error,
    onContinue: () => flow.submit(send),
  });
}

describe("onboarding flow, mounted", () => {
  it("keeps the step through a gate error and retries only the read", async () => {
    let sends = 0;
    let fetches = 0;
    let failFetch = true;
    const deps: Deps = {
      fetchState: () => {
        fetches++;
        if (failFetch) return Promise.reject(new Error("offline"));
        return Promise.resolve({ flockMissing: false, unlockedStep: 3 });
      },
      resetFlock: () => Promise.resolve({ reset: false }),
      toast: () => {},
    };
    const send = () => {
      sends++;
      return Promise.resolve({ unlockedStep: 3 });
    };
    const initial: FlowReadState = { flockMissing: false, unlockedStep: 2 };
    const props = { deps, initial, send };

    let renderer!: Renderer;
    await act(async () => {
      renderer = create(createElement(TestRoute, { ...props, showGate: false, stepKey: "a" }));
    });
    const steps = () => renderer.root.findAll((i) => (i as unknown as { type: unknown }).type === "step");
    expect(steps()).toHaveLength(1);
    expect(steps()[0]!.props.screen).toBe(2);

    // 1. Continue: the save lands, the fresh read fails.
    await act(async () => {
      await (steps()[0]!.props.onContinue as () => Promise<unknown>)();
    });
    expect(sends).toBe(1);
    expect(fetches).toBe(1);

    // 2. The gate query is now in error: the step stays because the flow holds it.
    await act(async () => {
      renderer.update(createElement(TestRoute, { ...props, showGate: true, stepKey: "a" }));
    });
    expect(steps()).toHaveLength(1);
    expect(steps()[0]!.props.error).toBe(STEP_TRANSITION_FAILED);
    expect(steps()[0]!.props.screen).toBe(2);

    // 3. A fresh step instance: its Continue retries the read only, and the screen moves on.
    failFetch = false;
    await act(async () => {
      renderer.update(createElement(TestRoute, { ...props, showGate: true, stepKey: "b" }));
    });
    await act(async () => {
      await (steps()[0]!.props.onContinue as () => Promise<unknown>)();
    });
    expect(sends).toBe(1);
    expect(fetches).toBe(2);

    // Nothing is held any more, so the gate's view shows; without it the step is on 3.
    expect(steps()).toHaveLength(0);
    await act(async () => {
      renderer.update(createElement(TestRoute, { ...props, showGate: false, stepKey: "b" }));
    });
    expect(steps()[0]!.props.screen).toBe(3);
    act(() => renderer.unmount());
  });
});
