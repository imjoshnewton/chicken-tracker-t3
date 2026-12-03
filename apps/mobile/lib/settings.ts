import type { Appearance } from "./appearance";

/** The privacy policy page; the Settings row is hidden while this is null (no page exists yet). */
export const PRIVACY_POLICY_URL: string | null = null;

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
