import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import type { AppRouter } from "@flocknerd/api";
import { QueryClient } from "@tanstack/query-core";
import { TRPCClientError, createTRPCClient, type TRPCLink } from "@trpc/client";
import { createTRPCQueryUtils } from "@trpc/react-query";
import { observable } from "@trpc/server/observable";
import superjson from "superjson";
import {
  ONBOARDING_EGG_LOG_MESSAGES,
  ONBOARDING_GROUP_MESSAGES,
  ONBOARDING_NAME_MAX,
  ONBOARDING_NO_FLOCK_MESSAGE,
  PRIMARY_GOAL_OPTIONS,
  SETUP_INTENT_OPTIONS,
  STEP_SAVE_FAILED,
  STEP_TRANSITION_FAILED,
  blankGroupForm,
  dateOnlyToLocalDate,
  eggLogSubmission,
  groupFormsFrom,
  groupsSubmission,
  toDateOnly,
  todayDateOnly,
  type GroupForm,
} from "@flocknerd/shared";

import {
  createOnboardingFlow,
  createStepRunner,
  eggCountLabel,
  eggLogStepForm,
  finishTransition,
  flockFormFromContext,
  groupSheetError,
  groupSheetFieldError,
  groupsReducer,
  onboardingNav,
  stepEggCount,
  summaryRowLabel,
  welcomeFormFrom,
  type FlowReadState,
  type OnboardingNav,
} from "./onboardingFlow";
import { requireOnboardingDone } from "./freshQuery";
import { trpc } from "./trpc";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

const found = (unlockedStep = 2): FlowReadState => ({ flockMissing: false, unlockedStep });
const missing = (unlockedStep = 2): FlowReadState => ({ flockMissing: true, unlockedStep });

describe("onboardingNav", () => {
  const run = (events: Parameters<typeof onboardingNav>[1][]) =>
    events.reduce<OnboardingNav | null>((s, e) => onboardingNav(s, e), null);

  it("loads at the returned step, and Back walks down from there", () => {
    expect(run([{ type: "load", unlockedStep: 5 }])).toEqual({ screenStep: 5, unlockedStep: 5 });
    expect(run([{ type: "load", unlockedStep: 5 }, { type: "back" }, { type: "back" }, { type: "back" }])).toEqual({
      screenStep: 2,
      unlockedStep: 5,
    });
  });

  it("advances from the screen's own step, not the returned ceiling", () => {
    const back = run([{ type: "load", unlockedStep: 5 }, { type: "back" }, { type: "back" }, { type: "back" }]);
    const once = onboardingNav(back, { type: "saved", unlockedStep: 5 });
    expect(once).toEqual({ screenStep: 3, unlockedStep: 5 });
    expect(onboardingNav(once, { type: "saved", unlockedStep: 3 })).toEqual({ screenStep: 4, unlockedStep: 5 });
  });

  it("sets the screen on the first load only", () => {
    expect(run([{ type: "load", unlockedStep: 3 }, { type: "back" }, { type: "load", unlockedStep: 4 }])).toEqual({
      screenStep: 2,
      unlockedStep: 4,
    });
  });

  it("stays within 1 and 5", () => {
    expect(run([{ type: "load", unlockedStep: 1 }, { type: "back" }])).toEqual({ screenStep: 1, unlockedStep: 1 });
    expect(run([{ type: "load", unlockedStep: 5 }, { type: "saved", unlockedStep: 5 }])).toEqual({
      screenStep: 5,
      unlockedStep: 5,
    });
  });

  it("reset goes back to the flock step at most", () => {
    const at4 = run([{ type: "load", unlockedStep: 4 }]);
    expect(onboardingNav(at4, { type: "reset" })).toEqual({ screenStep: 2, unlockedStep: 2 });
    const at1 = run([{ type: "load", unlockedStep: 4 }, { type: "back" }, { type: "back" }, { type: "back" }]);
    expect(onboardingNav(at1, { type: "reset" })).toEqual({ screenStep: 1, unlockedStep: 2 });
  });
});

describe("createStepRunner", () => {
  it("sends once for two concurrent submits", async () => {
    const runner = createStepRunner<number>();
    let sends = 0;
    const send = deferred<number>();
    const first = runner.submit(
      () => {
        sends++;
        return send.promise;
      },
      () => Promise.resolve(),
    );
    const second = await runner.submit(
      () => {
        sends++;
        return Promise.resolve(2);
      },
      () => Promise.resolve(),
    );
    expect(second).toBe("ignored");
    expect(runner.phase()).toBe("sending");
    send.resolve(1);
    expect(await first).toBe("done");
    expect(sends).toBe(1);
  });

  it("keeps the send's error and sends again on the next submit", async () => {
    const runner = createStepRunner<number>();
    let sends = 0;
    const failing = () => {
      sends++;
      return Promise.reject({ data: { code: "PRECONDITION_FAILED" } });
    };
    expect(await runner.submit(failing, () => Promise.resolve())).toBe("sendFailed");
    expect(runner.phase()).toBe("idle");
    expect((runner.lastError() as { data: { code: string } }).data.code).toBe("PRECONDITION_FAILED");
    expect(await runner.submit(failing, () => Promise.resolve())).toBe("sendFailed");
    expect(sends).toBe(2);
  });

  it("retries only the transition after a save, then ignores everything once done", async () => {
    const runner = createStepRunner<number>();
    let sends = 0;
    const seen: number[] = [];
    const send = () => {
      sends++;
      return Promise.resolve(7);
    };
    let fail = true;
    const transition = (r: number) => {
      seen.push(r);
      if (fail) {
        fail = false;
        return Promise.reject(new Error("read failed"));
      }
      return Promise.resolve();
    };
    expect(await runner.submit(send, transition)).toBe("transitionFailed");
    expect(runner.phase()).toBe("saved");
    expect(await runner.submit(send, transition)).toBe("done");
    expect(sends).toBe(1);
    expect(seen).toEqual([7, 7]);
    expect(runner.phase()).toBe("done");
    expect(await runner.submit(send, transition)).toBe("ignored");
    expect(sends).toBe(1);
  });

  it("ignores a submit while the transition hangs", async () => {
    const runner = createStepRunner<number>();
    const hang = deferred<void>();
    void runner.submit(
      () => Promise.resolve(1),
      () => hang.promise,
    );
    await tick();
    expect(runner.phase()).toBe("transitioning");
    expect(
      await runner.submit(
        () => Promise.resolve(1),
        () => Promise.resolve(),
      ),
    ).toBe("ignored");
  });
});

type FetchPlan = (() => Promise<FlowReadState>)[];

function harness(opts: { fetches?: FetchPlan; fallback?: FlowReadState; resetFlock?: () => Promise<unknown> } = {}) {
  const fetches = [...(opts.fetches ?? [])];
  const counts = { fetch: 0, reset: 0 };
  const toasts: string[] = [];
  const flow = createOnboardingFlow({
    fetchState: () => {
      counts.fetch++;
      const next = fetches.shift();
      return next ? next() : Promise.resolve(opts.fallback ?? found(5));
    },
    resetFlock: () => {
      counts.reset++;
      return opts.resetFlock ? opts.resetFlock() : Promise.resolve({ reset: true });
    },
    toast: (m) => toasts.push(m),
  });
  return { flow, counts, toasts, fetches };
}

function counter(unlockedStep: number) {
  const sent = { count: 0 };
  const send = () => {
    sent.count++;
    return Promise.resolve({ unlockedStep });
  };
  return { sent, send };
}

describe("createOnboardingFlow: saving a step", () => {
  it("a failed refresh after a save keeps the screen; Continue retries the read without sending again", async () => {
    const { flow, counts } = harness({ fetches: [() => Promise.reject(new Error("offline"))], fallback: found(3) });
    flow.load(found(2));
    const { sent, send } = counter(3);

    expect(await flow.submit(send)).toBe("transitionFailed");
    expect(sent.count).toBe(1);
    expect(flow.state().error).toBe(STEP_TRANSITION_FAILED);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.holdContent()).toBe(true);
    expect(flow.busy()).toBe(false);

    expect(await flow.submit(send)).toBe("done");
    expect(sent.count).toBe(1);
    expect(counts.fetch).toBe(2);
    expect(flow.state().nav).toEqual({ screenStep: 3, unlockedStep: 3 });
    expect(flow.state().error).toBeNull();
    expect(flow.holdContent()).toBe(false);
  });

  it("reads fresh once per attempt", async () => {
    const { flow, counts } = harness({ fallback: found(2) });
    flow.load(found(1));
    await flow.submit(counter(2).send);
    expect(counts.fetch).toBe(1);
    await flow.submit(counter(3).send);
    expect(counts.fetch).toBe(2);
    expect(flow.state().nav).toEqual({ screenStep: 3, unlockedStep: 3 });
  });

  it("is busy and holds content while sending and transitioning", async () => {
    const { flow } = harness({ fallback: found(2) });
    flow.load(found(1));
    const send = deferred<{ unlockedStep: number }>();
    const run = flow.submit(() => send.promise);
    expect(flow.busy()).toBe(true);
    expect(flow.holdContent()).toBe(true);
    expect(flow.state().phase).toBe("sending");
    expect(flow.back()).toBe(false);
    expect(await flow.submit(() => Promise.resolve({ unlockedStep: 9 }))).toBe("ignored");
    send.resolve({ unlockedStep: 2 });
    expect(await run).toBe("done");
    expect(flow.busy()).toBe(false);
    expect(flow.state().nav?.screenStep).toBe(2);
  });

  it("Back, then Continue again on a step that was done, sends the edit once more", async () => {
    const { flow } = harness({ fallback: found(3) });
    flow.load(found(2));
    const { sent, send } = counter(3);
    expect(await flow.submit(send)).toBe("done");
    expect(flow.state().nav?.screenStep).toBe(3);
    expect(flow.back()).toBe(true);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 3 });
    expect(await flow.submit(send)).toBe("done");
    expect(sent.count).toBe(2);
    expect(flow.state().nav?.screenStep).toBe(3);
  });

  it("Back several steps, then Continue, moves one step from the screen shown", async () => {
    const { flow } = harness({ fallback: found(5) });
    flow.load(found(5));
    flow.back();
    flow.back();
    flow.back();
    expect(flow.state().nav?.screenStep).toBe(2);
    expect(await flow.submit(counter(5).send)).toBe("done");
    expect(flow.state().nav).toEqual({ screenStep: 3, unlockedStep: 5 });
  });

  it("submitFinish uses the finish as its transition", async () => {
    const { flow, counts } = harness();
    flow.load(found(5));
    let finished = 0;
    const result = await flow.submitFinish(
      () => Promise.resolve({ unlockedStep: 5 }),
      async () => {
        finished++;
      },
    );
    expect(result).toBe("done");
    expect(finished).toBe(1);
    expect(counts.fetch).toBe(0);
  });

  it("ignores submits before the first load", async () => {
    const { flow } = harness();
    expect(await flow.submit(counter(2).send)).toBe("ignored");
  });
});

describe("createOnboardingFlow: send failures", () => {
  const notFound = () => Promise.reject({ data: { code: "NOT_FOUND" } });

  it("NOT_FOUND with the flock missing recovers once and resets", async () => {
    const { flow, counts, toasts } = harness({ fetches: [() => Promise.resolve(missing(4))], fallback: found(2) });
    flow.load(found(4));
    expect(await flow.submit(notFound)).toBe("sendFailed");
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().error).toBeNull();
    expect(toasts).toEqual([ONBOARDING_NO_FLOCK_MESSAGE]);
  });

  it("NOT_FOUND with the flock found is a save failure", async () => {
    const { flow, counts } = harness({ fallback: found(4) });
    flow.load(found(4));
    await flow.submit(notFound);
    expect(counts.reset).toBe(0);
    expect(counts.fetch).toBe(1);
    expect(flow.state().error).toBe(STEP_SAVE_FAILED);
    expect(flow.state().nav?.screenStep).toBe(4);
  });

  it("PRECONDITION_FAILED whose read fails is a save failure", async () => {
    const { flow } = harness({ fetches: [() => Promise.reject(new Error("offline"))] });
    flow.load(found(3));
    await flow.submit(() => Promise.reject({ data: { code: "PRECONDITION_FAILED" } }));
    expect(flow.state().error).toBe(STEP_SAVE_FAILED);
  });

  it("any other error is a save failure, with no read", async () => {
    const { flow, counts } = harness();
    flow.load(found(3));
    await flow.submit(() => Promise.reject(new TypeError("Network request failed")));
    expect(counts.fetch).toBe(0);
    expect(flow.state().error).toBe(STEP_SAVE_FAILED);
    expect(flow.holdContent()).toBe(false);
  });
});

describe("createOnboardingFlow: missing-flock recovery", () => {
  for (const step of [2, 3, 4, 5]) {
    it(`a load at step ${step} with the flock missing resets once`, async () => {
      const { flow, counts, toasts } = harness({ fallback: found(2) });
      flow.load(missing(step));
      expect(flow.recovering()).not.toBeNull();
      expect(flow.holdContent()).toBe(true);
      await flow.recovering();
      expect(counts.reset).toBe(1);
      expect(counts.fetch).toBe(1);
      expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
      expect(toasts).toEqual([ONBOARDING_NO_FLOCK_MESSAGE]);
      expect(flow.recovering()).toBeNull();
    });
  }

  it("concurrent recoveries share one reset", async () => {
    const reset = deferred<unknown>();
    const { flow, counts } = harness({ fallback: found(2), resetFlock: () => reset.promise });
    flow.load(missing(4));
    flow.load(missing(4));
    reset.resolve({ reset: true });
    await flow.recovering();
    expect(counts.reset).toBe(1);
  });

  it("a fresh read after a save that says the flock is missing resets instead of advancing", async () => {
    const { flow, counts } = harness({ fetches: [() => Promise.resolve(missing(3))], fallback: found(2) });
    flow.load(found(2));
    await flow.submit(counter(3).send);
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().error).toBeNull();
  });

  it("regression: step 2 can save the replacement flock after its own save found the flock gone", async () => {
    const { flow, counts } = harness({
      fetches: [() => Promise.resolve(missing(3)), () => Promise.resolve(found(2))],
      fallback: found(3),
    });
    flow.load(found(2));
    const { sent, send } = counter(3);
    await flow.submit(send);
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().phase).toBe("idle");

    expect(await flow.submit(send)).toBe("done");
    expect(sent.count).toBe(2);
    expect(flow.state().nav).toEqual({ screenStep: 3, unlockedStep: 3 });
  });

  it("regression: a step-1 save that finds the flock gone lands on a working step 2, and step 1 works again", async () => {
    const { flow, counts } = harness({
      fetches: [() => Promise.resolve(missing(4)), () => Promise.resolve(found(2))],
      fallback: found(3),
    });
    flow.load(found(4));
    flow.back();
    flow.back();
    flow.back();
    expect(flow.state().nav?.screenStep).toBe(1);
    const welcome = counter(4);
    await flow.submit(welcome.send);
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.busy()).toBe(false);
    expect(flow.holdContent()).toBe(false);

    // Step 2 saves the replacement flock and moves on.
    const flock = counter(3);
    expect(await flow.submit(flock.send)).toBe("done");
    expect(flock.sent.count).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 3, unlockedStep: 3 });

    // Back to step 1: Continue sends the welcome again and moves to step 2.
    flow.back();
    flow.back();
    expect(flow.state().nav?.screenStep).toBe(1);
    expect(await flow.submit(welcome.send)).toBe("done");
    expect(welcome.sent.count).toBe(2);
    expect(flow.state().nav?.screenStep).toBe(2);
  });

  it("a step-1 runner from before a recovery is never reused", async () => {
    const stale = deferred<{ unlockedStep: number }>();
    const { flow } = harness({ fallback: found(2) });
    flow.load(found(3));
    flow.back();
    flow.back();
    const staleRun = flow.submit(() => stale.promise);
    flow.load(missing(3));
    await flow.recovering();
    expect(flow.state().nav).toEqual({ screenStep: 1, unlockedStep: 2 });
    const { sent, send } = counter(2);
    expect(await flow.submit(send)).toBe("done");
    expect(sent.count).toBe(1);
    expect(flow.state().nav?.screenStep).toBe(2);
    stale.resolve({ unlockedStep: 2 });
    await staleRun;
    expect(flow.state().nav?.screenStep).toBe(2);
  });

  it("a transition that started before a recovery does nothing when it ends after it", async () => {
    const stale = deferred<FlowReadState>();
    const { flow } = harness({ fetches: [() => stale.promise], fallback: found(2) });
    flow.load(found(2));
    const run = flow.submit(counter(3).send);
    await tick();
    expect(flow.state().phase).toBe("transitioning");

    flow.load(missing(3));
    await flow.recovering();
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });

    stale.resolve(found(3));
    await run;
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().error).toBeNull();
    expect(flow.state().phase).toBe("idle");
  });

  it("nothing is sent and Back does nothing until the whole recovery is done", async () => {
    const reset = deferred<unknown>();
    const finalRead = deferred<FlowReadState>();
    const staleRead = deferred<FlowReadState>();
    const { flow, counts } = harness({
      fetches: [() => staleRead.promise, () => finalRead.promise],
      fallback: found(3),
      resetFlock: () => reset.promise,
    });
    flow.load(found(3));
    const staleRun = flow.submit(counter(4).send);
    await tick();

    flow.load(missing(3));
    const { sent, send } = counter(3);
    expect(await flow.submit(send)).toBe("ignored");
    expect(flow.back()).toBe(false);
    expect(sent.count).toBe(0);
    expect(flow.holdContent()).toBe(true);

    // The earlier transition's fresh read also finds the flock gone: it joins the same recovery.
    staleRead.resolve(missing(4));
    await staleRun;
    expect(counts.reset).toBe(1);

    reset.resolve({ reset: true });
    await tick();
    expect(await flow.submit(send)).toBe("ignored");
    expect(flow.state().nav?.screenStep).toBe(3);

    finalRead.resolve(found(2));
    await flow.recovering();
    await tick();
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(await flow.submit(send)).toBe("done");
    expect(sent.count).toBe(1);
    expect(counts.reset).toBe(1);
  });

  it("a failed recovery holds every submit until Retry succeeds", async () => {
    let failReset = true;
    const { flow, counts } = harness({
      fallback: missing(4),
      resetFlock: () => (failReset ? Promise.reject(new Error("offline")) : Promise.resolve({ reset: true })),
    });
    flow.load(missing(4));
    await flow.recovering();
    expect(flow.recoveryFailed()).toBe(true);
    expect(flow.state().recoveryFailed).toBe(true);
    expect(flow.recovering()).toBeNull();
    const { sent, send } = counter(3);
    expect(await flow.submit(send)).toBe("ignored");
    expect(sent.count).toBe(0);

    failReset = false;
    const fetchesBefore = counts.fetch;
    await flow.retryRecovery();
    expect(counts.fetch).toBeGreaterThan(fetchesBefore);
    expect(flow.recoveryFailed()).toBe(false);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
  });

  it("a retry after the reset landed but the read failed still moves to the flock step", async () => {
    const { flow } = harness({
      fetches: [() => Promise.reject(new Error("offline")), () => Promise.resolve(found(2))],
      fallback: found(2),
    });
    flow.load(missing(4));
    await flow.recovering();
    expect(flow.recoveryFailed()).toBe(true);
    await flow.retryRecovery();
    expect(flow.recoveryFailed()).toBe(false);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
  });
});

describe("step forms", () => {
  it("welcome starts on the first options and keeps saved answers", () => {
    expect(welcomeFormFrom({})).toEqual({
      setupIntent: SETUP_INTENT_OPTIONS[0].value,
      primaryGoal: PRIMARY_GOAL_OPTIONS[0].value,
    });
    expect(
      welcomeFormFrom({ welcome: { setupIntent: "backfilling_recent_activity", primaryGoal: "routine_planning" } }),
    ).toEqual({ setupIntent: "backfilling_recent_activity", primaryGoal: "routine_planning" });
  });

  it("the flock form starts blank on chickens and keeps the saved flock", () => {
    expect(flockFormFromContext({})).toEqual({ name: "", type: "chickens", description: "" });
    expect(flockFormFromContext({ flock: { name: "Back yard", type: "quail", description: "Six birds" } })).toEqual({
      name: "Back yard",
      type: "quail",
      description: "Six birds",
    });
  });
});

describe("groupsReducer", () => {
  const form = (key: string, over: Partial<GroupForm> = {}): GroupForm => ({ ...blankGroupForm(key), ...over });

  it("steps one group's count within 1 to 999 and leaves the others alone", () => {
    const forms = [form("a", { countText: "3" }), form("b", { countText: "5" })];
    expect(groupsReducer(forms, { type: "step", key: "a", delta: 1 }).map((f) => f.countText)).toEqual(["4", "5"]);
    expect(groupsReducer(forms, { type: "step", key: "b", delta: -1 }).map((f) => f.countText)).toEqual(["3", "4"]);
    expect(groupsReducer([form("a", { countText: "1" })], { type: "step", key: "a", delta: -1 })[0]!.countText).toBe(
      "1",
    );
    expect(groupsReducer([form("a", { countText: "abc" })], { type: "step", key: "a", delta: 1 })[0]!.countText).toBe(
      "1",
    );
  });

  it("a step for an unknown key changes nothing", () => {
    const forms = [form("a", { countText: "3" })];
    expect(groupsReducer(forms, { type: "step", key: "zz", delta: 1 })).toEqual(forms);
  });

  it("put replaces the group with that key in place, else appends", () => {
    const forms = [form("a", { breed: "Silkie" }), form("b", { breed: "Orpington" })];
    expect(groupsReducer(forms, { type: "put", form: form("a", { breed: "Brahma" }) }).map((f) => f.breed)).toEqual([
      "Brahma",
      "Orpington",
    ]);
    expect(groupsReducer(forms, { type: "put", form: form("c", { breed: "Ameraucana" }) }).map((f) => f.key)).toEqual(
      ["a", "b", "c"],
    );
  });

  it("remove drops the group, but never the last one", () => {
    const forms = [form("a"), form("b")];
    expect(groupsReducer(forms, { type: "remove", key: "a" }).map((f) => f.key)).toEqual(["b"]);
    const one = [form("a")];
    expect(groupsReducer(one, { type: "remove", key: "a" })).toEqual(one);
  });
});

describe("groupSheetError", () => {
  const valid = (): GroupForm => ({ ...blankGroupForm("k"), breed: "Silkie", countText: "4", yearText: "250" });

  it("names the first failing field", () => {
    expect(groupSheetError({ ...valid(), breed: "  " })).toBe("breed");
    expect(groupSheetError({ ...valid(), countText: "0" })).toBe("count");
    expect(groupSheetError({ ...valid(), yearText: "abc", yearEdited: true })).toBe("rate");
    expect(groupSheetError({ ...valid(), yearText: "abc" })).toBe("rate");
  });

  it("is null for a valid form", () => {
    expect(groupSheetError(valid())).toBeNull();
    expect(groupSheetError({ ...valid(), yearText: "250–300" })).toBeNull();
  });
});

describe("breed groups: stored rates", () => {
  it("an untouched prefilled rate is submitted exactly, even after a count step", () => {
    let n = 0;
    const newKey = () => `k${n++}`;
    const stored = 0.7397260273972602;
    const forms = groupFormsFrom(
      [{ id: "b1", name: "Girls", breed: "Silkie", description: "", count: 3, averageProduction: stored }],
      null,
      newKey,
    );
    const stepped = groupsReducer(forms, { type: "step", key: forms[0]!.key, delta: 1 });
    const result = groupsSubmission(stepped);
    expect(result).toEqual({
      ok: true,
      groups: [{ id: "b1", name: "Girls", breed: "Silkie", description: "", count: 4, averageProduction: stored }],
    });
  });
});

describe("createOnboardingFlow: step 3 with the flock gone", () => {
  it("a NOT_FOUND save (a stale breed id) with the flock missing resets to the flock step", async () => {
    const { flow, counts, toasts } = harness({ fetches: [() => Promise.resolve(missing(3))], fallback: found(2) });
    flow.load(found(3));
    expect(flow.state().nav?.screenStep).toBe(3);
    expect(await flow.submit(() => Promise.reject({ data: { code: "NOT_FOUND" } }))).toBe("sendFailed");
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().error).toBeNull();
    expect(toasts).toEqual([ONBOARDING_NO_FLOCK_MESSAGE]);
  });
});

describe("groupSheetFieldError (the sheet's starting error after a failed Continue)", () => {
  const valid = (): GroupForm => ({ ...blankGroupForm("k"), breed: "Silkie", countText: "4", yearText: "250" });

  it("puts each error under its own field with the shared message", () => {
    expect(groupSheetFieldError(valid(), "breed")).toEqual({ field: "breed", message: ONBOARDING_GROUP_MESSAGES.breed });
    expect(groupSheetFieldError(valid(), "count")).toEqual({ field: "count", message: ONBOARDING_GROUP_MESSAGES.count });
    expect(groupSheetFieldError(valid(), "rate")).toEqual({ field: "rate", message: ONBOARDING_GROUP_MESSAGES.rate });
  });

  it("a length error goes under the name when the name is too long, else under the breed", () => {
    const longName = { ...valid(), name: "x".repeat(ONBOARDING_NAME_MAX + 1) };
    expect(groupSheetFieldError(longName, "long")).toEqual({ field: "name", message: ONBOARDING_GROUP_MESSAGES.long });
    const longBreed = { ...valid(), breed: "x".repeat(ONBOARDING_NAME_MAX + 1) };
    expect(groupSheetFieldError(longBreed, "long")).toEqual({ field: "breed", message: ONBOARDING_GROUP_MESSAGES.long });
  });

  it("Continue's first error opens the sheet on the same error Done would show", () => {
    const forms = [valid(), { ...valid(), key: "bad", countText: "0" }];
    const result = groupsSubmission(forms);
    if (result.ok) throw new Error("expected errors");
    const first = result.errors[0]!;
    const form = forms.find((f) => f.key === first.key)!;
    expect(groupSheetFieldError(form, first.field)).toEqual(groupSheetFieldError(form, groupSheetError(form)!));
    expect(groupSheetFieldError(form, first.field).field).toBe("count");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Steps 4–5

describe("egg log step form", () => {
  const today = "2026-12-03";

  it("a saved future date prefills today", () => {
    const form = eggLogStepForm({ skipped: false, date: "2026-12-09", count: 4 }, today, []);
    expect(form.date).toBe(today);
    expect(form.mode).toBe("log");
    expect(form.countText).toBe("4");
  });

  it("a saved past day is kept", () => {
    expect(eggLogStepForm({ skipped: false, date: "2026-11-30", count: 2 }, today, []).date).toBe("2026-11-30");
  });

  it("an empty count is a count error", () => {
    const form = { ...eggLogStepForm(undefined, today, []), mode: "log" as const, countText: "" };
    expect(eggLogSubmission(form, today, [])).toEqual({ ok: false, error: "count" });
    expect(ONBOARDING_EGG_LOG_MESSAGES.count).toBe("Enter how many eggs, 1 or more.");
  });

  it("Skip sends only that it was skipped", () => {
    const form = { ...eggLogStepForm(undefined, today, []), countText: "abc" };
    expect(form.mode).toBe("skip");
    expect(eggLogSubmission(form, today, [])).toEqual({ ok: true, input: { skipped: true } });
  });

  it("an unknown breed is dropped, from the prefilled form and from what is sent", () => {
    const saved = { skipped: false, date: today, count: 3, breedId: "gone" };
    expect(eggLogStepForm(saved, today, ["b1"]).breedId).toBe("");
    expect(eggLogStepForm({ ...saved, breedId: "b1" }, today, ["b1"]).breedId).toBe("b1");
    const form = { ...eggLogStepForm(saved, today, ["b1"]), breedId: "gone" };
    expect(eggLogSubmission(form, today, ["b1"])).toEqual({
      ok: true,
      input: { skipped: false, date: today, count: 3, notes: "" },
    });
  });

  it("the count stepper stays within 1 and the egg limit, and starts an empty count at 1", () => {
    expect(stepEggCount("", 1)).toBe("1");
    expect(stepEggCount("", -1)).toBe("1");
    expect(stepEggCount("3", 1)).toBe("4");
    expect(stepEggCount("3", -1)).toBe("2");
    expect(stepEggCount("1", -1)).toBe("1");
    expect(stepEggCount("999", 1)).toBe("999");
    expect(eggCountLabel("1")).toBe("1 egg");
    expect(eggCountLabel("12")).toBe("12 eggs");
    expect(eggCountLabel("")).toBe("No eggs entered");
  });
});

describe("egg log step: the day picked is the day sent", () => {
  /** The local calendar day of an instant in a zone, worked out without the app's date code. */
  const dayIn = (instant: Date, timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pinned: Record<string, Record<string, string>> = {
    "America/Los_Angeles": { "2026-12-04T07:30:00.000Z": "2026-12-03", "2026-12-03T11:30:00.000Z": "2026-12-03" },
    "Pacific/Auckland": { "2026-12-04T07:30:00.000Z": "2026-12-04", "2026-12-03T11:30:00.000Z": "2026-12-04" },
  };

  afterEach(() => {
    setSystemTime();
  });

  for (const at of ["2026-12-04T07:30:00.000Z", "2026-12-03T11:30:00.000Z"]) {
    it(`at ${at} (${zone}): today → form → submission → the mutation's input`, async () => {
      setSystemTime(new Date(at));
      const expected = pinned[zone]?.[at] ?? dayIn(new Date(at), zone);
      expect(expected).toBe(dayIn(new Date(at), zone));

      const today = todayDateOnly();
      expect(today).toBe(expected);
      // The picker hands back local midnight of the day chosen; DateRow turns it back into a day.
      const picked = toDateOnly(dateOnlyToLocalDate(today));
      const form = { ...eggLogStepForm(undefined, today, ["b1"]), mode: "log" as const, date: picked, countText: "6" };
      const result = eggLogSubmission(form, today, ["b1"]);
      if (!result.ok) throw new Error(`expected ok, got ${result.error}`);

      // Through the real tRPC client: the operation's input, and its superjson wire form, carry the same string.
      const inputs: unknown[] = [];
      const link: TRPCLink<AppRouter> = () => ({ op }) =>
        observable((observer) => {
          inputs.push(op.input);
          observer.next({ result: { type: "data", data: { unlockedStep: 5 } } });
          observer.complete();
          return () => {};
        });
      const client = createTRPCClient<AppRouter>({ links: [link] });
      await client.onboarding.saveFirstEggLog.mutate(result.input);
      expect(inputs).toHaveLength(1);
      expect((inputs[0] as { date: string }).date).toBe(expected);
      expect((superjson.serialize(inputs[0]).json as { date: string }).date).toBe(expected);
    });
  }
});

describe("finishTransition (with the real query client)", () => {
  function gate(answers: (() => Promise<unknown>)[]) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const link: TRPCLink<AppRouter> = () => ({ op }) =>
      observable((observer) => {
        const answer = answers.shift();
        void (answer ? answer() : Promise.reject(new Error("No scripted answer"))).then(
          (data) => {
            observer.next({ result: { type: "data", data } });
            observer.complete();
          },
          (e) => observer.error(TRPCClientError.from(e instanceof Error ? e : new Error(String(e)))),
        );
        void op;
        return () => {};
      });
    const client = trpc.createClient({ links: [link] });
    const utils = createTRPCQueryUtils<AppRouter>({ queryClient, client });
    return { utils };
  }

  const readState = (needsOnboarding: boolean) => () =>
    Promise.resolve({ needsOnboarding, unlockedStep: 5, flockMissing: false, context: {}, flock: null });

  function setup(answers: (() => Promise<unknown>)[]) {
    const { utils } = gate(answers);
    const order: string[] = [];
    const finishes = { count: 0 };
    const transition = finishTransition({
      requireDone: async () => {
        const s = await requireOnboardingDone(utils);
        order.push("requireDone");
        return s;
      },
      markStale: () => {
        order.push("markStale");
      },
      navigate: () => {
        order.push("navigate");
      },
      haptic: () => {
        order.push("haptic");
        throw new Error("no haptics here");
      },
    });
    const { flow } = harness();
    flow.load(found(5));
    const finish = () => {
      finishes.count++;
      return Promise.resolve({ completedAt: "2026-12-03 10:00:00.000" });
    };
    return { flow, order, finishes, run: () => flow.submitFinish(finish, transition) };
  }

  it("a failed read fails the transition, never navigates, and the retry doesn't finish again", async () => {
    const s = setup([() => Promise.reject(new Error("offline")), readState(false)]);
    expect(await s.run()).toBe("transitionFailed");
    expect(s.order).toEqual([]);
    expect(s.finishes.count).toBe(1);
    expect(s.flow.state().error).toBe(STEP_TRANSITION_FAILED);
    expect(s.flow.holdContent()).toBe(true);

    expect(await s.run()).toBe("done");
    expect(s.finishes.count).toBe(1);
    expect(s.order).toEqual(["requireDone", "markStale", "navigate", "haptic"]);
  });

  it("a read that still needs onboarding fails the same way", async () => {
    const s = setup([readState(true)]);
    expect(await s.run()).toBe("transitionFailed");
    expect(s.order).toEqual([]);
    expect(s.finishes.count).toBe(1);
    expect(await s.run()).toBe("transitionFailed");
    expect(s.finishes.count).toBe(1);
    expect(s.order).toEqual([]);
  });

  it("a done read navigates once, after the read, and never dispatches a step save", async () => {
    const s = setup([readState(false)]);
    expect(await s.run()).toBe("done");
    expect(s.order).toEqual(["requireDone", "markStale", "navigate", "haptic"]);
    expect(s.finishes.count).toBe(1);
    expect(s.flow.state().nav?.screenStep).toBe(5);
    expect(await s.run()).toBe("ignored");
    expect(s.finishes.count).toBe(1);
  });

  it("a markStale that throws doesn't stop the hand-off", async () => {
    const { utils } = gate([readState(false)]);
    let navigated = 0;
    const transition = finishTransition({
      requireDone: () => requireOnboardingDone(utils),
      markStale: () => {
        throw new Error("cache");
      },
      navigate: () => {
        navigated++;
      },
      haptic: () => {},
    });
    await transition();
    expect(navigated).toBe(1);
  });
});

describe("createOnboardingFlow: steps 4 and 5 with the flock gone", () => {
  const precondition = () => Promise.reject({ data: { code: "PRECONDITION_FAILED" } });

  it("a step-4 save refused with PRECONDITION_FAILED resets to the flock step", async () => {
    const { flow, counts, toasts } = harness({ fetches: [() => Promise.resolve(missing(4))], fallback: found(2) });
    flow.load(found(4));
    expect(await flow.submit(precondition)).toBe("sendFailed");
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().error).toBeNull();
    expect(toasts).toEqual([ONBOARDING_NO_FLOCK_MESSAGE]);
  });

  it("a finish refused with PRECONDITION_FAILED resets to the flock step and never runs the hand-off", async () => {
    const { flow, counts, toasts } = harness({ fetches: [() => Promise.resolve(missing(5))], fallback: found(2) });
    flow.load(found(5));
    let handedOff = 0;
    const result = await flow.submitFinish(precondition, async () => {
      handedOff++;
    });
    expect(result).toBe("sendFailed");
    expect(handedOff).toBe(0);
    expect(counts.reset).toBe(1);
    expect(flow.state().nav).toEqual({ screenStep: 2, unlockedStep: 2 });
    expect(flow.state().error).toBeNull();
    expect(toasts).toEqual([ONBOARDING_NO_FLOCK_MESSAGE]);
  });

  it("a finish refused while the flock is still there is a save failure, sent again on Continue", async () => {
    const { flow } = harness({ fallback: found(5) });
    flow.load(found(5));
    let sends = 0;
    const refuse = () => {
      sends++;
      return precondition();
    };
    expect(await flow.submitFinish(refuse, async () => {})).toBe("sendFailed");
    expect(flow.state().error).toBe(STEP_SAVE_FAILED);
    expect(await flow.submitFinish(refuse, async () => {})).toBe("sendFailed");
    expect(sends).toBe(2);
  });
});

describe("summary rows", () => {
  it("reads label, value and detail", () => {
    expect(summaryRowLabel({ kind: "flock", label: "Flock", value: "Main Coop", detail: "Chickens" })).toBe(
      "Flock, Main Coop, Chickens",
    );
    expect(summaryRowLabel({ kind: "firstLog", label: "First log", value: "Skipped", detail: null })).toBe(
      "First log, Skipped",
    );
  });
});

describe("createOnboardingFlow: nothing re-sends after finish", () => {
  it("finish lands, the read fails: Back does nothing, Continue retries only the read, finish is sent once", async () => {
    const { flow } = harness();
    flow.load(found(5));
    let finishes = 0;
    let reads = 0;
    const send = () => {
      finishes++;
      return Promise.resolve({ completedAt: "now" });
    };
    const handOff = async () => {
      reads++;
      if (reads < 3) throw new Error("offline");
    };

    expect(await flow.submitFinish(send, handOff)).toBe("transitionFailed");
    expect(flow.state().phase).toBe("saved");
    expect(flow.state().backDisabled).toBe(true);
    expect(flow.back()).toBe(false);
    expect(flow.state().nav?.screenStep).toBe(5);
    // Even a plain submit on step 5 retries the stored hand-off: it never sends, and never runs a step move.
    expect(await flow.submit(() => Promise.resolve({ unlockedStep: 5 }))).toBe("transitionFailed");
    expect(finishes).toBe(1);
    expect(reads).toBe(2);
    expect(flow.state().nav?.screenStep).toBe(5);
    expect(await flow.submitFinish(send, handOff)).toBe("done");
    expect(finishes).toBe(1);
    expect(reads).toBe(3);
    expect(flow.back()).toBe(false);
    expect(flow.state().backDisabled).toBe(true);
  });

  it("Back stays enabled on step 5 before finish is sent, and after a finish that failed to send", async () => {
    const { flow } = harness({ fallback: found(5) });
    flow.load(found(5));
    expect(flow.state().backDisabled).toBe(false);
    expect(await flow.submitFinish(() => Promise.reject(new TypeError("Network request failed")), async () => {})).toBe(
      "sendFailed",
    );
    expect(flow.state().backDisabled).toBe(false);
    expect(flow.back()).toBe(true);
    expect(flow.state().nav?.screenStep).toBe(4);
  });

  it("Back is disabled while a step saves", async () => {
    const { flow } = harness({ fallback: found(3) });
    flow.load(found(2));
    const send = deferred<{ unlockedStep: number }>();
    const run = flow.submit(() => send.promise);
    expect(flow.state().backDisabled).toBe(true);
    send.resolve({ unlockedStep: 3 });
    await run;
    expect(flow.state().backDisabled).toBe(false);
  });
});
