// TODO(rotate): this literal is public in git history. Rotate the Clerk
// webhook signing secret, set CLERK_WEBHOOK_SECRET, then delete the fallback.
const LEGACY_WEBHOOK_SECRET = "whsec_ITq1TGfSvKy1eKVfFnUkkLTDuwHWR1Rp";

/**
 * The Svix signing secret for the Clerk user webhook, from the server
 * environment. Falls back to the legacy value (with a warning that never
 * includes the secret) until the variable is configured.
 */
export function getWebhookSecret(): string {
  const configured = process.env.CLERK_WEBHOOK_SECRET?.trim();
  if (configured) {
    return configured;
  }
  console.warn(
    "CLERK_WEBHOOK_SECRET is not set; falling back to the legacy webhook secret. Rotate it and set the variable.",
  );
  return LEGACY_WEBHOOK_SECRET;
}
