/** Cookie names shared by the server layout (read) and the shell (write). */
export const APPEARANCE_COOKIE = "fn-appearance";
export const FLOCK_COOKIE = "fn-flock";

const ONE_YEAR_SECONDS = 31536000;

/** A site-wide, year-long, Lax cookie assignment for `document.cookie`. */
export function cookieString(name: string, value: string): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
}

/** Client only. */
export function writeCookie(name: string, value: string): void {
  document.cookie = cookieString(name, value);
}

/** The decoded value of `name` in a `document.cookie` string; null when missing or empty. */
export function cookieValueFrom(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1 || part.slice(0, eq).trim() !== name) continue;
    const raw = part.slice(eq + 1).trim();
    if (!raw) return null;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/** Client only: the live cookie, not the (possibly cached) server prop. */
export function readCookie(name: string): string | null {
  return cookieValueFrom(document.cookie, name);
}
