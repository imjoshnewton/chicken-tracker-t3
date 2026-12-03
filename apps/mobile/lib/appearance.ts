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
