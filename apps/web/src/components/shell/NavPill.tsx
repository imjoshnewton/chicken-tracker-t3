import Link from "next/link";

/** Every shell control shows this ring on keyboard focus. */
export const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hs-primary";

/**
 * Focus ring for controls on the teal hero card, the month strip and the site footer (yellow on teal, ≥ 3:1). Lives
 * here, in a module without "use client", so server components can use the string too.
 */
export const FOCUS_RING_ON_HERO =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hs-action";

/** Colour-only transitions, 150 ms, and only when motion is welcome. */
export const COLOR_TRANSITION = "motion-safe:transition-colors motion-safe:duration-150";

const SIDEBAR_BASE = `flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[22px] px-3.5 text-left text-[0.9375rem] ${FOCUS_RING} ${COLOR_TRANSITION}`;

/** Sidebar item look, shared by links and the Sign out button. */
export function sidebarItemClass(active: boolean): string {
  return active
    ? `${SIDEBAR_BASE} bg-hs-hero font-semibold text-hs-hero-text`
    : `${SIDEBAR_BASE} font-medium text-hs-text-accent hover:bg-hs-bg`;
}

/**
 * Phone tabs: four equal-width tabs, icon over a small label, each at least 44 × 48 px
 * (≈ 51 px wide at a 320 px viewport).
 */
const TAB_BASE = `flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-3xl px-1 py-1 text-xs ${FOCUS_RING} ${COLOR_TRANSITION}`;

/**
 * The label never truncates: below the width where "History" stops fitting in a tab it is
 * visually hidden (still the link's name). The query is in em, so it follows the browser's
 * text-size setting: at 200 % text the labels hide up to ≈ 600 px instead of overflowing.
 * 18.6875em ≈ 299 px at 16 px text: tab width (viewport − 114 px of bar padding, gaps and Add) / 4
 * must hold the ≈ 2.75rem (44 px) label plus padding.
 */
const TAB_LABEL = "whitespace-nowrap leading-4 [@media(max-width:18.6875em)]:sr-only";

export function NavPill({
  href,
  label,
  icon,
  active,
  trailing,
  variant,
  ariaLabel,
}: {
  href: string;
  label: string;
  icon?: React.ReactNode;
  active: boolean;
  trailing?: React.ReactNode;
  variant: "sidebar" | "tab";
  /** Overrides the accessible name (e.g. to include an unread count). */
  ariaLabel?: string;
}) {
  if (variant === "sidebar") {
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        aria-label={ariaLabel}
        className={sidebarItemClass(active)}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {trailing}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={ariaLabel}
      className={
        active
          ? `${TAB_BASE} bg-hs-hero font-semibold text-hs-hero-text`
          : `${TAB_BASE} font-medium text-hs-text-accent`
      }
    >
      {icon}
      <span className={TAB_LABEL}>{label}</span>
      {trailing}
    </Link>
  );
}
