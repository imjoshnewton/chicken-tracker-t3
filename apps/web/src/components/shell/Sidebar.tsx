"use client";

import { useClerk } from "@clerk/nextjs";
import Link from "next/link";
import { useRef, useState } from "react";
import { LuPlus } from "react-icons/lu";
import { primaryNav, secondaryNav, type NavKey } from "../../lib/shell/nav";
import { signOutClearingSelection } from "../../lib/shell/sign-out";
import { useAddDialog } from "../homestead/add/AddDialogProvider";
import { ARIA_DISABLED } from "../homestead/ui/Buttons";
import { useCurrentFlock } from "./CurrentFlockProvider";
import { FlockSwitcher } from "./FlockSwitcher";
import { LogoMark } from "./LogoMark";
import { PRIMARY_ICONS } from "./nav-icons";
import { COLOR_TRANSITION, FOCUS_RING, NavPill } from "./NavPill";
import { NotificationsLink } from "./NotificationsLink";

/**
 * Clerk sign-out with a pending state, for onboarding (the shell signs out from Settings); the look comes from the
 * caller. While pending it is `aria-disabled` + `aria-busy` (never `disabled`, which drops focus) and ignores clicks.
 */
export function SignOutButton({ className }: { className: string }) {
  const { signOut } = useClerk();
  const [pending, setPending] = useState(false);
  // Synchronous guard: a second click before the pending render lands still sends one sign-out.
  const sending = useRef(false);

  return (
    <button
      type="button"
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      className={`${className} ${ARIA_DISABLED}`}
      onClick={async () => {
        if (sending.current) return;
        sending.current = true;
        setPending(true);
        try {
          // The next person on this browser starts on their own default flock.
          await signOutClearingSelection(() => signOut({ redirectUrl: "/" }));
        } catch {
          // Nothing was cleared for good (the helper put the selection back); the button offers it again.
          sending.current = false;
          setPending(false);
          return;
        }
        // A hard load: drops every cache and module singleton (the sign-out latch included).
        window.location.assign("/");
      }}
    >
      <span className="min-w-0 truncate">{pending ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}

export function Sidebar({ active }: { active: NavKey | null }) {
  const { current } = useCurrentFlock();
  const { openAdd } = useAddDialog();
  const settings = secondaryNav.find(item => item.key === "settings")!;

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-[220px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-hs-border bg-hs-surface px-4 py-6 wide:flex"
    >
      <Link
        href="/app"
        aria-label="FlockNerd home"
        className={`flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl px-1.5 ${FOCUS_RING}`}
      >
        <LogoMark size={40} />
        <span className="min-w-0 truncate font-display text-[1.375rem] font-extrabold text-hs-primary">
          FlockNerd
        </span>
      </Link>

      <FlockSwitcher variant="sidebar" />

      <ul className="flex flex-col gap-1">
        {primaryNav(current?.id ?? null).map(item => (
          <li key={item.key}>
            <NavPill
              variant="sidebar"
              href={item.href}
              label={item.label}
              icon={PRIMARY_ICONS[item.key]}
              active={active === item.key}
            />
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={(event) => openAdd(undefined, event.currentTarget)}
        className={`flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-full bg-hs-hero-warm px-4 text-[0.9375rem] font-semibold text-hs-hero-on-warm ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        <LuPlus aria-hidden="true" size={20} className="shrink-0" />
        <span className="min-w-0 truncate">Add</span>
      </button>

      <div className="flex-grow" />

      <ul className="flex flex-col gap-1 border-t border-hs-divider pt-3">
        <li>
          <NotificationsLink variant="sidebar" active={active === "notifications"} />
        </li>
        <li>
          <NavPill
            variant="sidebar"
            href={settings.href}
            label={settings.label}
            active={active === "settings"}
          />
        </li>
      </ul>
    </nav>
  );
}
