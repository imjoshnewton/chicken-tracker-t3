import {
  EGG_COUNT_MAX,
  ONBOARDING_GROUP_MESSAGES,
  ONBOARDING_NAME_MAX,
  ONBOARDING_NO_FLOCK_MESSAGE,
  ONBOARDING_STEP_COUNT,
  PRIMARY_GOAL_OPTIONS,
  SETUP_INTENT_OPTIONS,
  STEP_SAVE_FAILED,
  STEP_TRANSITION_FAILED,
  clampOnboardingStep,
  eggLogFormFrom,
  groupsSubmission,
  stepGroupCount,
  type DateOnly,
  type EggLogForm,
  type GroupField,
  type GroupForm,
  type OnboardingSummaryRow,
} from "@flocknerd/shared";

import type { OnboardingState } from "./freshQuery";

// ---------------------------------------------------------------------------------------------------------------
// Navigation

/** `screenStep` is the screen shown; `unlockedStep` is the furthest step the server has reached (a ceiling). */
export type OnboardingNav = { screenStep: number; unlockedStep: number };

export type OnboardingNavEvent =
  | { type: "load"; unlockedStep: number }
  | { type: "saved"; unlockedStep: number }
  | { type: "back" }
  | { type: "reset" };

/**
 * The first load picks up at the server's step; a save moves one step on from the screen's own step (never to the
 * returned ceiling, so Back several steps then Continue walks forward one at a time); a reset goes back to the
 * flock step at most.
 */
export function onboardingNav(s: OnboardingNav | null, e: OnboardingNavEvent): OnboardingNav | null {
  if (e.type === "load") {
    const step = clampOnboardingStep(e.unlockedStep);
    if (s === null) return { screenStep: step, unlockedStep: step };
    return { ...s, unlockedStep: Math.max(s.unlockedStep, step) };
  }
  if (s === null) return null;
  switch (e.type) {
    case "saved":
      return {
        screenStep: Math.min(s.screenStep + 1, ONBOARDING_STEP_COUNT),
        unlockedStep: Math.max(s.unlockedStep, clampOnboardingStep(e.unlockedStep)),
      };
    case "back":
      return { ...s, screenStep: Math.max(1, s.screenStep - 1) };
    case "reset":
      return { screenStep: Math.min(s.screenStep, 2), unlockedStep: 2 };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// One step's save

export type RunnerPhase = "idle" | "sending" | "transitioning" | "saved" | "done";
export type RunResult = "done" | "sendFailed" | "transitionFailed" | "ignored";

export type StepRunner<R> = {
  submit(send: () => Promise<R>, transition: (r: R) => Promise<void>): Promise<RunResult>;
  phase(): RunnerPhase;
  lastError(): unknown;
};

/**
 * One write per press, and never a second write for a save that landed: the phase is set synchronously before
 * anything is awaited. A save whose transition failed (`saved`) retries only the transition with the stored result.
 */
export function createStepRunner<R>(): StepRunner<R> {
  let phase: RunnerPhase = "idle";
  let stored: { r: R } | null = null;
  let error: unknown = null;

  return {
    async submit(send, transition) {
      if (phase === "sending" || phase === "transitioning" || phase === "done") return "ignored";
      if (phase === "idle") {
        phase = "sending";
        try {
          stored = { r: await send() };
        } catch (e) {
          phase = "idle";
          error = e;
          return "sendFailed";
        }
      }
      phase = "transitioning";
      try {
        await transition(stored!.r);
      } catch (e) {
        phase = "saved";
        error = e;
        return "transitionFailed";
      }
      phase = "done";
      return "done";
    },
    phase: () => phase,
    lastError: () => error,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The flow

/** The part of the onboarding state the flow reads. */
export type FlowReadState = Pick<OnboardingState, "flockMissing" | "unlockedStep">;

export type OnboardingFlowDeps = {
  /** A fresh read that rejects on failure (`fetchOnboardingState`): cached data never stands in. */
  fetchState(): Promise<FlowReadState>;
  resetFlock(): Promise<unknown>;
  toast(message: string): void;
};

export type OnboardingFlowState = {
  nav: OnboardingNav | null;
  /** The current screen's runner. */
  phase: RunnerPhase;
  error: string | null;
  fieldErrors: Record<string, string>;
  busy: boolean;
  holdContent: boolean;
  /** Back is refused: while a save is in flight, and on the last step once `finish` has landed. */
  backDisabled: boolean;
  recovering: boolean;
  recoveryFailed: boolean;
};

export type StepSave = () => Promise<{ unlockedStep: number }>;

export type OnboardingFlow = {
  state(): OnboardingFlowState;
  subscribe(fn: () => void): () => void;
  load(s: FlowReadState): void;
  submit(send: StepSave): Promise<RunResult>;
  /** The last step: `send` is the finish write, and `finish` replaces the step move (it never dispatches `saved`). */
  submitFinish(send: () => Promise<unknown>, finish: () => Promise<void>): Promise<RunResult>;
  back(): boolean;
  setFieldErrors(errors: Record<string, string>): void;
  busy(): boolean;
  holdContent(): boolean;
  recovering(): Promise<boolean> | null;
  recoveryFailed(): boolean;
  retryRecovery(): Promise<boolean>;
};

type Entry = {
  runner: StepRunner<{ unlockedStep: number }>;
  epoch: number;
  screen: number;
  /** Set on the finish runner: every later attempt on it runs this hand-off, never a step move. */
  finish?: () => Promise<void>;
};

/**
 * Everything about saving onboarding steps, kept above the step content so a remounted step (or a gate refetch)
 * never loses a save in progress. One runner per screen; a missing-flock recovery bumps the epoch, drops the
 * flock-dependent runners (2–5) and ignores anything a runner from an earlier epoch would still do.
 */
export function createOnboardingFlow(deps: OnboardingFlowDeps): OnboardingFlow {
  let nav: OnboardingNav | null = null;
  let error: string | null = null;
  let fieldErrors: Record<string, string> = {};
  let epoch = 0;
  let recovering: Promise<boolean> | null = null;
  let recoveryFailed = false;
  const runners = new Map<number, Entry>();
  const listeners = new Set<() => void>();
  let snapshot: OnboardingFlowState;

  const currentPhase = (): RunnerPhase => (nav ? (runners.get(nav.screenStep)?.runner.phase() ?? "idle") : "idle");
  const busy = () => recovering !== null || currentPhase() === "sending" || currentPhase() === "transitioning";
  const holdContent = () => busy() || currentPhase() === "saved";
  const currentEntry = () => (nav ? runners.get(nav.screenStep) : undefined);
  /** `finish` landed (its hand-off may still be failing): nothing on this screen may send again. */
  const finishLanded = () => {
    const entry = currentEntry();
    if (!entry?.finish || entry.epoch !== epoch) return false;
    const phase = entry.runner.phase();
    return phase === "transitioning" || phase === "saved" || phase === "done";
  };
  const backDisabled = () => busy() || finishLanded();

  const build = (): OnboardingFlowState => ({
    nav,
    phase: currentPhase(),
    error,
    fieldErrors,
    busy: busy(),
    holdContent: holdContent(),
    backDisabled: backDisabled(),
    recovering: recovering !== null,
    recoveryFailed,
  });
  snapshot = build();

  const notify = () => {
    snapshot = build();
    listeners.forEach((l) => l());
  };

  /** Moves the screen; arriving on a screen whose save finished (or landed) gives it a fresh runner. */
  const dispatch = (e: OnboardingNavEvent) => {
    const before = nav?.screenStep;
    nav = onboardingNav(nav, e);
    if (nav && nav.screenStep !== before) {
      error = null;
      fieldErrors = {};
      const entry = runners.get(nav.screenStep);
      const phase = entry?.runner.phase();
      // A landed finish is never dropped: its runner is what keeps `finish` from being sent twice.
      if ((phase === "done" || phase === "saved") && !entry?.finish) runners.delete(nav.screenStep);
    }
  };

  const runRecovery = (body: () => Promise<void>): Promise<boolean> => {
    let finish!: (v: boolean) => void;
    const promise = new Promise<boolean>((r) => {
      finish = r;
    });
    // Stored before anything else, so every concurrent caller joins this one.
    recovering = promise;
    epoch++;
    for (const step of [...runners.keys()]) if (step >= 2) runners.delete(step);
    error = null;
    fieldErrors = {};
    notify();
    void (async () => {
      try {
        await body();
        dispatch({ type: "reset" });
        recoveryFailed = false;
        deps.toast(ONBOARDING_NO_FLOCK_MESSAGE);
      } catch {
        recoveryFailed = true;
      }
      recovering = null;
      notify();
      finish(true);
    })();
    return promise;
  };

  /** True when the flock was missing (handled, or failed into the error view): the caller then does nothing more. */
  const recover = (s: FlowReadState): Promise<boolean> => {
    if (recovering) return recovering;
    if (!s.flockMissing) return Promise.resolve(false);
    return runRecovery(async () => {
      await deps.resetFlock();
      await deps.fetchState();
    });
  };

  const onSendFailed = async (e: unknown, entry: Entry) => {
    const code = (e as { data?: { code?: unknown } | null } | null)?.data?.code;
    if (code === "PRECONDITION_FAILED" || code === "NOT_FOUND") {
      try {
        const s = await deps.fetchState();
        if (entry.epoch !== epoch) return;
        if (await recover(s)) return;
      } catch {
        // The read failed too: a save failure.
      }
    }
    if (entry.epoch !== epoch) return;
    error = STEP_SAVE_FAILED;
  };

  const stepTransition = (entry: Entry) => async (r: { unlockedStep: number }) => {
    if (entry.epoch !== epoch) return;
    notify();
    const s = await deps.fetchState();
    if (entry.epoch !== epoch) return;
    if (await recover(s)) {
      // The welcome save landed before the flock was found gone: the next screen is the flock step either way, so
      // move there (the reset leaves screen 1 where it is).
      if (entry.screen === 1 && !recoveryFailed && nav?.screenStep === 1) {
        dispatch({ type: "saved", unlockedStep: 2 });
        notify();
      }
      return;
    }
    if (entry.epoch !== epoch) return;
    dispatch({ type: "saved", unlockedStep: r.unlockedStep });
  };

  const run = async (
    send: StepSave,
    transition: (entry: Entry) => (r: { unlockedStep: number }) => Promise<void>,
    finish?: () => Promise<void>,
  ): Promise<RunResult> => {
    if (recovering || recoveryFailed || !nav) return "ignored";
    const screen = nav.screenStep;
    let entry = runners.get(screen);
    // Only a runner of the current epoch is ever used: one from before a recovery (screen 1 keeps its entry) is
    // replaced, so its stale state never locks Continue.
    if (!entry || entry.epoch !== epoch) {
      entry = { runner: createStepRunner(), epoch, screen };
      runners.set(screen, entry);
    }
    const phase = entry.runner.phase();
    if (phase === "sending" || phase === "transitioning" || phase === "done") return "ignored";
    // The finish runner keeps the hand-off it was first given; a new one is taken only before anything landed.
    if (phase === "idle") entry.finish = finish;
    const handOff = entry.finish;
    if (handOff) transition = (en) => async () => {
      if (en.epoch !== epoch) return;
      await handOff();
    };
    const e = entry;
    error = null;
    fieldErrors = {};
    const result = e.runner.submit(
      () => {
        notify();
        return send();
      },
      (r) => {
        if (e.epoch !== epoch) return Promise.resolve();
        notify();
        return transition(e)(r);
      },
    );
    notify();
    const outcome = await result;
    if (e.epoch !== epoch) return outcome;
    if (outcome === "sendFailed") await onSendFailed(e.runner.lastError(), e);
    else if (outcome === "transitionFailed" && e.epoch === epoch) error = STEP_TRANSITION_FAILED;
    notify();
    return outcome;
  };

  return {
    state: () => snapshot,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    load(s) {
      dispatch({ type: "load", unlockedStep: s.unlockedStep });
      notify();
      void recover(s);
    },
    submit: (send) => run(send, stepTransition),
    submitFinish: (send, finish) =>
      run(
        async () => {
          await send();
          return { unlockedStep: ONBOARDING_STEP_COUNT };
        },
        stepTransition,
        finish,
      ),
    back() {
      if (recovering || !nav) return false;
      if (backDisabled()) return false;
      dispatch({ type: "back" });
      notify();
      return true;
    },
    setFieldErrors(errors) {
      fieldErrors = errors;
      notify();
    },
    busy,
    holdContent,
    recovering: () => recovering,
    recoveryFailed: () => recoveryFailed,
    retryRecovery() {
      if (recovering) return recovering;
      if (!recoveryFailed) return Promise.resolve(false);
      // A reset that landed before its read failed leaves the flock no longer "missing": the screen still moves.
      return runRecovery(async () => {
        const s = await deps.fetchState();
        if (s.flockMissing) {
          await deps.resetFlock();
          await deps.fetchState();
        }
      });
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Step forms

type OnboardingContext = Partial<OnboardingState["context"]>;

type SetupIntent = (typeof SETUP_INTENT_OPTIONS)[number]["value"];
type PrimaryGoal = (typeof PRIMARY_GOAL_OPTIONS)[number]["value"];

export type WelcomeForm = { setupIntent: SetupIntent; primaryGoal: PrimaryGoal };

/** The saved answers, else the first option of each (as the web does). */
export function welcomeFormFrom(ctx: OnboardingContext | null | undefined): WelcomeForm {
  const intent = ctx?.welcome?.setupIntent;
  const goal = ctx?.welcome?.primaryGoal;
  return {
    setupIntent: SETUP_INTENT_OPTIONS.find((o) => o.value === intent)?.value ?? SETUP_INTENT_OPTIONS[0].value,
    primaryGoal: PRIMARY_GOAL_OPTIONS.find((o) => o.value === goal)?.value ?? PRIMARY_GOAL_OPTIONS[0].value,
  };
}

export type FlockForm = { name: string; type: string; description: string };

/** The saved flock draft, else a blank one on chickens. */
export function flockFormFromContext(ctx: OnboardingContext | null | undefined): FlockForm {
  const flock = ctx?.flock;
  return {
    name: flock?.name ?? "",
    type: flock?.type?.trim() ? flock.type : "chickens",
    description: flock?.description ?? "",
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Breed groups (step 3)

export type GroupEvent =
  | { type: "step"; key: string; delta: 1 | -1 }
  | { type: "put"; form: GroupForm }
  | { type: "remove"; key: string };

/** The breed step's list: a stepper press, a sheet's Done (replace, else append) and Remove (never the last one). */
export function groupsReducer(forms: GroupForm[], e: GroupEvent): GroupForm[] {
  switch (e.type) {
    case "step":
      return forms.map((f) => (f.key === e.key ? { ...f, countText: stepGroupCount(f, e.delta) } : f));
    case "put":
      return forms.some((f) => f.key === e.form.key)
        ? forms.map((f) => (f.key === e.form.key ? e.form : f))
        : [...forms, e.form];
    case "remove":
      return forms.length <= 1 ? forms : forms.filter((f) => f.key !== e.key);
  }
}

/** The sheet's check before Done: the first error the whole-step check would give this one group. */
export function groupSheetError(f: GroupForm): GroupField | null {
  const result = groupsSubmission([f]);
  return result.ok ? null : (result.errors[0]?.field ?? null);
}

/** The sheet's fields an error can sit under. */
export type GroupSheetField = "breed" | "name" | "count" | "rate";

/**
 * Where the sheet shows a group error, and its text: a too-long name under the name, any other length error under
 * the breed. (A too-long description also lands under the breed: the sheet has no description field, and a stored
 * description was already checked against the same limit by the server, so this is practically unreachable.)
 */
export function groupSheetFieldError(f: GroupForm, field: GroupField): { field: GroupSheetField; message: string } {
  const message = ONBOARDING_GROUP_MESSAGES[field];
  if (field !== "long") return { field, message };
  return { field: f.name.trim().length > ONBOARDING_NAME_MAX ? "name" : "breed", message };
}

// ---------------------------------------------------------------------------------------------------------------
// First egg log (step 4)

type SavedEggLog = Parameters<typeof eggLogFormFrom>[0];

/** The saved first log (a future day becomes today), with a breed that is no longer in the flock dropped. */
export function eggLogStepForm(saved: SavedEggLog, today: DateOnly, breedIds: string[]): EggLogForm {
  const form = eggLogFormFrom(saved, today);
  return breedIds.includes(form.breedId) ? form : { ...form, breedId: "" };
}

/** The count stepper: an empty or invalid count starts at 1; it stays within 1 and the egg limit. */
export function stepEggCount(countText: string, delta: 1 | -1): string {
  const t = countText.trim();
  const current = /^\d+$/.test(t) ? Number(t) : 0;
  if (current < 1) return "1";
  return String(Math.min(EGG_COUNT_MAX, Math.max(1, current + delta)));
}

/** What the stepper announces. */
export function eggCountLabel(countText: string): string {
  const t = countText.trim();
  if (!/^\d+$/.test(t)) return "No eggs entered";
  const n = Number(t);
  return `${n} ${n === 1 ? "egg" : "eggs"}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Summary and finish (step 5)

/** A summary row as one accessible element. */
export function summaryRowLabel(row: OnboardingSummaryRow): string {
  return `${row.label}, ${row.value}${row.detail ? `, ${row.detail}` : ""}`;
}

export type FinishTransitionDeps = {
  /** A fresh read that rejects unless onboarding is done (`requireOnboardingDone`). */
  requireDone(): Promise<unknown>;
  /** Marks the app's own reads stale; not awaited, and its errors don't matter here. */
  markStale(): void;
  navigate(): void;
  haptic(): void;
};

/**
 * What runs after `finish` landed: confirm onboarding is done (a failure fails the transition, so a retry repeats
 * only this), then hand off to the app. It never moves the onboarding screen.
 */
export function finishTransition(deps: FinishTransitionDeps): () => Promise<void> {
  return async () => {
    await deps.requireDone();
    try {
      deps.markStale();
    } catch {
      // Today refetches what it needs.
    }
    deps.navigate();
    try {
      deps.haptic();
    } catch {
      // Haptics are a nicety.
    }
  };
}
