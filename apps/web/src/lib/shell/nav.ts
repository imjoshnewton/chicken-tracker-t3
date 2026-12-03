export type NavKey =
  | "flock"
  | "logs"
  | "expenses"
  | "notifications"
  | "settings";

export type NavItem = { key: NavKey; label: string; href: string };

export function primaryNav(currentFlockId: string | null): NavItem[] {
  return [
    {
      key: "flock",
      label: "Flock",
      href: currentFlockId
        ? `/app/flocks/${currentFlockId}`
        : "/app/flocks",
    },
    { key: "logs", label: "Logs", href: "/app/logs" },
    { key: "expenses", label: "Expenses", href: "/app/expenses" },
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
    case "flocks":
      return s[3] && s[4] === "summary" ? null : "flock";
    case "logs":
      return "logs";
    case "expenses":
      return "expenses";
    case "notifications":
      return "notifications";
    case "settings":
      return "settings";
    default:
      return null;
  }
}

/** The redesigned screens, which render without the legacy light island. */
const HOMESTEAD_PATHS = new Set(["/app", "/app/trends", "/app/history"]);

/** `true` for exactly `/app`, `/app/trends` and `/app/history` (one trailing slash tolerated). */
export function isHomesteadPath(pathname: string): boolean {
  const trimmed = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return HOMESTEAD_PATHS.has(trimmed);
}

export function flockIdFromPath(pathname: string): string | null {
  const s = segments(pathname);
  if (s[1] === "app" && s[2] === "flocks" && s[3]) return s[3];
  return null;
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
