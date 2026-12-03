import { isOnboardingPath } from "@lib/onboarding";

export type NavKey =
  | "today"
  | "trends"
  | "history"
  | "flock"
  | "notifications"
  | "settings";

export type PrimaryNavKey = "today" | "trends" | "history" | "flock";

export type NavItem = { key: NavKey; label: string; href: string };

export function primaryNav(currentFlockId: string | null): (NavItem & { key: PrimaryNavKey })[] {
  return [
    { key: "today", label: "Today", href: "/app" },
    { key: "trends", label: "Trends", href: "/app/trends" },
    { key: "history", label: "History", href: "/app/history" },
    {
      key: "flock",
      label: "Flock",
      href: currentFlockId
        ? `/app/flocks/${currentFlockId}`
        : "/app/flocks",
    },
  ];
}

export const secondaryNav: NavItem[] = [
  { key: "notifications", label: "Notifications", href: "/app/notifications" },
  { key: "settings", label: "Settings", href: "/app/settings" },
];

function segments(pathname: string): string[] {
  const trimmed = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return trimmed.split("/");
}

export function activeNavKey(pathname: string): NavKey | null {
  const s = segments(pathname);
  if (s[1] !== "app") return null;
  switch (s[2]) {
    case undefined:
      return "today";
    case "trends":
      return s.length === 3 ? "trends" : null;
    case "history":
      return s.length === 3 ? "history" : null;
    case "flocks":
      return s[3] && s[4] === "summary" ? null : "flock";
    case "notifications":
      return "notifications";
    case "settings":
      return "settings";
    default:
      return null;
  }
}

/**
 * The redesigned screens, which render without the legacy light island: one anchored pattern per
 * route, each tolerating one trailing slash.
 */
export const HOMESTEAD_ROUTES: readonly RegExp[] = [
  /^\/app\/?$/,
  /^\/app\/trends\/?$/,
  /^\/app\/history\/?$/,
  /^\/app\/notifications\/?$/,
  /^\/app\/settings\/?$/,
  // The Flock screen and its monthly summary: the list, /edit and /breeding stay legacy.
  /^\/app\/flocks\/[^/]+\/?$/,
  /^\/app\/flocks\/[^/]+\/summary\/?$/,
];

/** The Homestead routes, plus onboarding (its own Homestead screen, no sidebar or tab bar; see AppLayout). */
export function isHomesteadPath(pathname: string): boolean {
  return isOnboardingPath(pathname) || HOMESTEAD_ROUTES.some((route) => route.test(pathname));
}

/** The pages that read an old Logs / Expenses bookmark's `?flock=`: exactly `/app`, `/app/trends` and `/app/history`. */
const FLOCK_QUERY_ROUTES: readonly RegExp[] = [/^\/app\/?$/, /^\/app\/trends\/?$/, /^\/app\/history\/?$/];

export function acceptsFlockQuery(pathname: string): boolean {
  return FLOCK_QUERY_ROUTES.some((route) => route.test(pathname));
}

export function flockIdFromPath(pathname: string): string | null {
  const s = segments(pathname);
  if (s[1] === "app" && s[2] === "flocks" && s[3]) return s[3];
  return null;
}

/**
 * The flock a location names: the path's (`/app/flocks/{id}/…`), else on a page that accepts it its
 * `?flock=` (from an old Logs / Expenses bookmark), else null.
 */
export function flockIdFromLocation(pathname: string, search: string): string | null {
  const fromPath = flockIdFromPath(pathname);
  if (fromPath) return fromPath;
  if (!acceptsFlockQuery(pathname)) return null;
  return new URLSearchParams(search).get("flock") || null;
}

export const FLOCK_PARAMS_KEPT: Record<
  "" | "summary" | "edit" | "breeding",
  readonly string[]
> = {
  "": ["statsRange", "expenseMonths"],
  summary: ["month", "year"],
  edit: [],
  breeding: [],
};

export function flockSwitchHref(
  pathname: string,
  search: string,
  flockId: string,
): string | null {
  if (acceptsFlockQuery(pathname)) {
    // Navigate to the bare path so the old ?flock stops applying; otherwise only select.
    return new URLSearchParams(search).has("flock") ? pathname : null;
  }
  if (!flockIdFromPath(pathname)) return null;
  const rest = segments(pathname).slice(4);
  const sub = rest.join("/");
  const base = `/app/flocks/${flockId}${sub ? `/${sub}` : ""}`;
  const kept = Object.prototype.hasOwnProperty.call(FLOCK_PARAMS_KEPT, sub)
    ? FLOCK_PARAMS_KEPT[sub as keyof typeof FLOCK_PARAMS_KEPT]
    : [];
  const out = new URLSearchParams();
  new URLSearchParams(search).forEach((value, key) => {
    if (kept.includes(key)) out.append(key, value);
  });
  const qs = out.toString();
  return qs ? `${base}?${qs}` : base;
}

export function unreadCount(
  list: { read: boolean | null }[] | null | undefined,
): number {
  return list ? list.filter((n) => n.read === false).length : 0;
}

export function badgeText(n: number): string | null {
  if (n <= 0) return null;
  return n > 99 ? "99+" : String(n);
}
