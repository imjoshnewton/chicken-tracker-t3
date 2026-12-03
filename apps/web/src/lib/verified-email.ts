/**
 * Email addresses are only proof of identity once the provider has verified
 * them. Anything that links a sign-in to an existing account by email must go
 * through these helpers.
 */

type EmailLike = {
  emailAddress: string;
  verification?: { status?: string | null } | null;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The caller's verified email addresses, normalized. */
export function verifiedEmails(emailAddresses: readonly EmailLike[]): string[] {
  return emailAddresses
    .filter((email) => email.verification?.status === "verified")
    .map((email) => normalizeEmail(email.emailAddress));
}

/** True only when `email` is one of the caller's verified addresses. */
export function isVerifiedEmail(
  emailAddresses: readonly EmailLike[],
  email: string | null | undefined,
): boolean {
  if (!email) return false;
  return verifiedEmails(emailAddresses).includes(normalizeEmail(email));
}
