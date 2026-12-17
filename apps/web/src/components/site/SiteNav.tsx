"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { AccountMenu } from "@components/auth/AccountMenu";

import { APP_HREF, SIGN_IN_HREF, SIGN_UP_HREF, SITE_LINKS, isActiveSiteLink } from "../../lib/site/nav";
import { COLOR_TRANSITION, FOCUS_RING } from "../shell/NavPill";

const LINK_BASE = `flex h-11 items-center rounded-[22px] px-3.5 text-[0.9375rem] ${FOCUS_RING} ${COLOR_TRANSITION}`;

function linkClass(active: boolean): string {
  return active
    ? `${LINK_BASE} bg-hs-surface-muted font-semibold text-hs-primary`
    : `${LINK_BASE} font-medium text-hs-text-accent hover:bg-hs-surface-muted`;
}

/** 48 px pills in the wide bar; 44 px and tighter in the phone bar, so the logo, the action and Menu fit on one line. */
const PILL = `inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-[18px] text-sm font-semibold sm:h-12 sm:px-[22px] sm:text-[0.9375rem] ${FOCUS_RING} ${COLOR_TRANSITION}`;
/** White pill: Sign in. */
const PILL_SURFACE = `${PILL} border border-hs-border bg-hs-surface text-hs-primary hover:bg-hs-bg`;
/** The page's one yellow action: Start tracking. */
const PILL_ACTION = `${PILL} bg-hs-action text-hs-on-action hover:bg-hs-action/90`;
/** Teal: Open FlockNerd, for someone already signed in. */
const PILL_PRIMARY = `${PILL} bg-hs-primary text-hs-on-primary hover:bg-hs-primary/90`;

function MainAction({ signedIn }: { signedIn: boolean }) {
  return signedIn ? (
    <Link href={APP_HREF} className={PILL_PRIMARY}>
      Open FlockNerd
    </Link>
  ) : (
    <Link href={SIGN_UP_HREF} className={PILL_ACTION}>
      Start tracking
    </Link>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20" fill="none">
      {open ? (
        <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * The header's links and actions. From 640 px everything sits in the bar; below it the bar keeps the main action and
 * a menu button, and the links (with Sign in, or the account menu) open in a panel under the bar.
 */
export function SiteNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // A new page closes the menu.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const links = SITE_LINKS.map(({ href, label }) => {
    const active = isActiveSiteLink(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={linkClass(active)}
        onClick={() => setOpen(false)}
      >
        {label}
      </Link>
    );
  });

  return (
    <>
      <nav aria-label="Site" className="hidden items-center gap-1 sm:flex">
        {links}
        <span aria-hidden="true" className="w-2" />
        {signedIn ? null : (
          <Link href={SIGN_IN_HREF} className={PILL_SURFACE}>
            Sign in
          </Link>
        )}
        <span className={signedIn ? "" : "ml-1"}>
          <MainAction signedIn={signedIn} />
        </span>
        {signedIn ? (
          <span className="ml-1">
            <AccountMenu />
          </span>
        ) : null}
      </nav>

      <div className="flex items-center gap-2 sm:hidden">
        <MainAction signedIn={signedIn} />
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label="Menu"
          onClick={() => setOpen((o) => !o)}
          className={`flex size-11 shrink-0 items-center justify-center rounded-full border border-hs-border bg-hs-surface text-hs-primary ${FOCUS_RING} ${COLOR_TRANSITION}`}
        >
          <MenuIcon open={open} />
        </button>
      </div>

      <nav
        id={panelId}
        aria-label="Site"
        hidden={!open}
        className="basis-full rounded-3xl border border-hs-border bg-hs-surface p-2 sm:!hidden"
      >
        <div className="flex flex-col gap-1">{links}</div>
        <div className="mt-2 flex items-center gap-2 border-t border-hs-divider px-1 pt-3">
          {signedIn ? (
            <AccountMenu showName />
          ) : (
            <Link href={SIGN_IN_HREF} className={`${PILL_SURFACE} w-full`} onClick={() => setOpen(false)}>
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </>
  );
}
