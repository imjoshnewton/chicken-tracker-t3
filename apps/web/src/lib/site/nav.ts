/** The public site's header links, in order. */
export const SITE_LINKS = [
  { href: "/about", label: "About" },
  { href: "/blog", label: "Blog" },
  { href: "/support", label: "Support" },
] as const;

export const SIGN_IN_HREF = "/auth/sign-in";
export const SIGN_UP_HREF = "/auth/sign-up";
export const APP_HREF = "/app";

/**
 * The App Store listing. Null until the iPhone app is live: every "Get the iPhone app" link is hidden while it is,
 * rather than pointing nowhere.
 */
export const APP_STORE_URL: string | null = null;

/** A header link is current on its own page and on the pages under it (Blog on a post). */
export function isActiveSiteLink(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path === href || path.startsWith(`${href}/`);
}
