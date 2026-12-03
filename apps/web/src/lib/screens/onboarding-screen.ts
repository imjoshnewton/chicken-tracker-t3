/** What a step's save reports back: the step's action either took the input or didn't. */
export type StepResult = { ok: true } | { ok: false };

export type StepSubmitter = {
  /** Sends unless locked; on success stays locked for good (the step is about to unmount), on failure unlocks. */
  run(send: () => Promise<StepResult>, onSuccess: () => void, onFailure: () => void): Promise<void>;
  /** True from the moment a run starts until it fails; after a success, true until the step unmounts. */
  locked(): boolean;
  /** True only while `send` is in flight. */
  pending(): boolean;
};

/**
 * One step's submission latch. A success keeps it locked, so a second Continue (or Back) during the delayed
 * navigation can't send the step again. It lives in the keyed step's state: the next step starts with a fresh one.
 */
export function createStepSubmitter(): StepSubmitter {
  let locked = false;
  let pending = false;
  return {
    async run(send, onSuccess, onFailure) {
      if (locked) return;
      locked = true;
      pending = true;
      let result: StepResult;
      try {
        result = await send();
      } catch {
        result = { ok: false };
      }
      pending = false;
      if (result.ok) {
        onSuccess();
      } else {
        locked = false;
        onFailure();
      }
    },
    locked: () => locked,
    pending: () => pending,
  };
}

/** The persistent screen moves focus to the step's heading when the step changes, never on first entry. */
export function shouldFocusHeading(previousStep: number | null, step: number): boolean {
  return previousStep !== null && previousStep !== step;
}

/** The summary's flock: the saved one, else a named draft from the flock step, else none. */
export function summaryFlockView(
  loaded: { name: string; type: string | null } | null,
  draft: { name?: string; type?: string } | undefined,
): { name: string; type: string | null } | null {
  if (loaded) return loaded;
  const name = draft?.name?.trim();
  if (!name) return null;
  return { name, type: draft?.type?.trim() || null };
}
