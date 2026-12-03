import Link from "next/link";

/** Every shell control shows this ring on keyboard focus. */
export const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hs-primary";

/** Colour-only transitions, 150 ms, and only when motion is welcome. */
export const COLOR_TRANSITION = "motion-safe:transition-colors motion-safe:duration-150";

const SIDEBAR_BASE = `flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[22px] px-3.5 text-left text-[0.9375rem] ${FOCUS_RING} ${COLOR_TRANSITION}`;

/** Sidebar item look, shared by links and the Sign out button. */
export function sidebarItemClass(active: boolean): string {
  return active
    ? `${SIDEBAR_BASE} bg-hs-hero font-semibold text-hs-hero-text`
    : `${SIDEBAR_BASE} font-medium text-hs-text-accent hover:bg-hs-bg`;
}

const TAB_BASE = `flex min-h-12 items-center rounded-3xl text-sm ${FOCUS_RING} ${COLOR_TRANSITION}`;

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
          ? `${TAB_BASE} shrink-0 gap-2 bg-hs-hero px-4 font-semibold text-hs-hero-text`
          : `${TAB_BASE} min-w-0 flex-1 justify-center gap-1.5 px-2 font-medium text-hs-text-accent`
      }
    >
      {icon}
      <span className={active ? "truncate" : "truncate [@media(max-width:359px)]:sr-only"}>{label}</span>
      {trailing}
    </Link>
  );
}
