import type { Appearance } from "../appearance";

/** The privacy policy page; the Settings row and sign-in notice are hidden while this is null. */
export const PRIVACY_POLICY_URL: string | null = "https://flocknerd.com/privacy";

export function signInMethodLabel(providers: string[], email: string | null): string {
  const has = (word: string) => providers.some((p) => p.toLowerCase().includes(word));
  if (has("apple")) return "Signed in with Apple";
  if (has("google")) return "Signed in with Google";
  if (email?.trim()) return email.trim();
  return "Signed in";
}

export function profileName(u: { fullName: string | null; firstName: string | null; email: string | null }): string {
  for (const v of [u.fullName, u.firstName, u.email]) {
    if (v?.trim()) return v.trim();
  }
  return "Your account";
}

export function profileInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toUpperCase() : "?";
}

export const APPEARANCE_OPTIONS: { value: Appearance; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function appearanceLabel(a: Appearance): string {
  return APPEARANCE_OPTIONS.find((o) => o.value === a)?.label ?? "System";
}

export function defaultFlockLabel(flocks: { id: string; name: string }[], defaultId: string | null | undefined): string {
  return (defaultId && flocks.find((f) => f.id === defaultId)?.name) || "Not set";
}

export function appVersion(config: { version?: string } | null | undefined): string {
  const v = config?.version?.trim();
  return v ? v : "–";
}

export type ChooserState =
  | { kind: "idle" }
  | { kind: "saving"; id: string }
  | { kind: "reloading"; id: string }
  | { kind: "reloadFailed"; id: string };

/**
 * The default-flock choice: send once, then re-read before success. A reload that fails leaves the save done
 * (`reloadFailed`); `retryReload` re-reads without re-sending. `reset` (sheet opened or dismissed) starts a new
 * generation: anything still pending from before settles without calling back.
 *
 * Optional `beginSave` holds the app's save lock over the send and the re-read (released `"failed"` only when the
 * send threw, and before `onSaved`, so selecting the flock isn't refused); a stale run still releases it. Optional
 * `blocked` refuses a new choice (a sign out is under way).
 */
export function createDefaultFlockChooser(deps: {
  send(id: string): Promise<unknown>;
  reload(): Promise<boolean>;
  onSaved(id: string): void;
  onSendError(): void;
  onChange(s: ChooserState): void;
  beginSave?(): (outcome?: "ok" | "failed") => void;
  blocked?(): boolean;
}): {
  choose(id: string): Promise<void>;
  retryReload(): Promise<void>;
  state(): ChooserState;
  reset(): void;
  busy(): boolean;
} {
  let state: ChooserState = { kind: "idle" };
  let generation = 0;
  const set = (next: ChooserState) => {
    state = next;
    deps.onChange(next);
  };
  const begin = () => deps.beginSave?.() ?? (() => {});

  async function reloadThenFinish(id: string, gen: number, release: (outcome?: "ok" | "failed") => void) {
    set({ kind: "reloading", id });
    let fresh = false;
    try {
      fresh = await deps.reload();
    } catch {
      fresh = false;
    }
    // The save is confirmed either way; a failed re-read is still "ok".
    release("ok");
    if (gen !== generation) return;
    if (fresh) {
      set({ kind: "idle" });
      deps.onSaved(id);
    } else {
      set({ kind: "reloadFailed", id });
    }
  }

  return {
    async choose(id) {
      if (state.kind !== "idle" || deps.blocked?.()) return;
      const gen = generation;
      const release = begin();
      let ok = false;
      try {
        set({ kind: "saving", id });
        try {
          await deps.send(id);
          ok = true;
        } catch {
          release("failed");
          if (gen !== generation) return;
          set({ kind: "idle" });
          deps.onSendError();
          return;
        }
        if (gen !== generation) return;
        await reloadThenFinish(id, gen, release);
      } finally {
        release(ok ? "ok" : "failed");
      }
    },
    async retryReload() {
      if (state.kind !== "reloadFailed") return;
      const release = begin();
      try {
        await reloadThenFinish(state.id, generation, release);
      } finally {
        release("ok");
      }
    },
    state: () => state,
    reset() {
      generation += 1;
      set({ kind: "idle" });
    },
    busy: () => state.kind === "saving" || state.kind === "reloading",
  };
}

/**
 * Sign out without dropping a save. `request` commits pending chore ticks, then signs out at once when nothing
 * is in flight; otherwise it waits, and each `changed()` re-checks. A save or chore completion that failed while
 * it waited (`failures()` grew) blocks the sign out instead, so the failed entry can be retried first.
 */
export function createSignOutGate(deps: {
  busy(): boolean;
  failures(): number;
  flushChores(): void;
  signOut(): Promise<void>;
  afterSignOut(): void;
  onBlocked(): void;
  onChange(waiting: boolean): void;
}): { request(): Promise<void>; changed(): Promise<void>; waiting(): boolean; active(): boolean } {
  let phase: "idle" | "waiting" | "signingOut" = "idle";
  let mark = 0;

  const setWaiting = (w: boolean) => {
    const was = phase === "waiting";
    if (w) phase = "waiting";
    else if (was) phase = "idle";
    if (was !== w) deps.onChange(w);
  };

  async function signOut() {
    setWaiting(false);
    phase = "signingOut";
    try {
      await deps.signOut();
    } catch {
      phase = "idle";
      return;
    }
    phase = "idle";
    deps.afterSignOut();
  }

  async function check() {
    if (deps.busy()) {
      setWaiting(true);
      return;
    }
    if (deps.failures() > mark) {
      setWaiting(false);
      deps.onBlocked();
      return;
    }
    await signOut();
  }

  return {
    async request() {
      if (phase !== "idle") return;
      mark = deps.failures();
      deps.flushChores();
      await check();
    },
    async changed() {
      if (phase !== "waiting") return;
      await check();
    },
    waiting: () => phase === "waiting",
    /** A sign out is under way (waiting or signing out): new saves should not start. */
    active: () => phase !== "idle",
  };
}
