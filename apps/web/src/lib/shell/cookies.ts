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
