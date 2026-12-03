import { parseAppearance, type Appearance } from "@flocknerd/shared";

export { parseAppearance, resolveScheme } from "@flocknerd/shared";
export type { Appearance, Scheme } from "@flocknerd/shared";

/** Secure-store key for the saved appearance preference. */
export const APPEARANCE_KEY = "appearance";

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
