export type Appearance = "system" | "light" | "dark";
export type Scheme = "light" | "dark";

/** Secure-store key for the saved appearance preference. */
export const APPEARANCE_KEY = "appearance";

export function parseAppearance(raw: string | null | undefined): Appearance {
  return raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
}

export function resolveScheme(pref: Appearance, system: "light" | "dark" | null | undefined): Scheme {
  if (pref === "system") return system === "dark" ? "dark" : "light";
  return pref;
}

export type AppearanceController = {
  current: () => Appearance;
  /** Reads the saved value once; ignored if the user already chose. */
  start: () => Promise<void>;
  set: (next: Appearance) => Promise<void>;
};

/** Coordinates the startup load with explicit user choices: a choice always wins over a late load. */
export function createAppearanceController(deps: {
  load: () => Promise<string | null | undefined>;
  save: (value: Appearance) => Promise<void>;
  onChange: (value: Appearance) => void;
  initial?: Appearance;
}): AppearanceController {
  let value: Appearance = deps.initial ?? "system";
  let chosen = false;
  return {
    current: () => value,
    start: async () => {
      try {
        const saved = parseAppearance(await deps.load());
        if (chosen) return;
        value = saved;
        deps.onChange(value);
      } catch {}
    },
    set: async (next) => {
      chosen = true;
      value = next;
      deps.onChange(next);
      try {
        await deps.save(next);
      } catch {}
    },
  };
}
