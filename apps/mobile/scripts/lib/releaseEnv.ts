/**
 * What a store (TestFlight / App Store) build needs from the EXPO_PUBLIC_* values
 * Expo inlines into the Release JS bundle. Returns problems only; never echoes a value.
 */
export const PRODUCTION_API_URL = "https://flocknerd.com";

export function releaseEnvProblems(env: Record<string, string | undefined>): string[] {
  const problems: string[] = [];
  const clerk = (env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "").trim();
  if (!clerk) problems.push("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not set: nobody could sign in.");
  else if (!clerk.startsWith("pk_live_"))
    problems.push("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not a production key (pk_live_…).");
  const api = (env.EXPO_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  // Unlike Homeschool Flow, lib/trpc.ts falls back to localhost, so the API must be set.
  if (!api) problems.push(`EXPO_PUBLIC_API_URL is not set: the app would call localhost. Set it to ${PRODUCTION_API_URL}.`);
  else if (api !== PRODUCTION_API_URL)
    problems.push(`EXPO_PUBLIC_API_URL points somewhere other than ${PRODUCTION_API_URL}.`);
  return [...problems, ...demoEnvProblems(env)];
}

/**
 * What every Release build (Diawi or store) needs: demo mode off. Any value, not just "1", is refused: demo mode
 * (lib/demo) swaps Clerk and the API for built-in sample data.
 */
export function demoEnvProblems(env: Record<string, string | undefined>): string[] {
  if ((env.EXPO_PUBLIC_DEMO ?? "") !== "")
    return ["EXPO_PUBLIC_DEMO is set: the build would run demo mode on sample data. Unset it."];
  return [];
}
