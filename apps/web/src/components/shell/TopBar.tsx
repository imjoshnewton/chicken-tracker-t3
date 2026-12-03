"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeNavKey } from "../../lib/shell/nav";
import type { ShellProfile } from "../../lib/shell/profile";
import { FlockSwitcher } from "./FlockSwitcher";
import { LogoMark } from "./LogoMark";
import { COLOR_TRANSITION, FOCUS_RING } from "./NavPill";
import { NotificationsLink } from "./NotificationsLink";

/**
 * Phone-width bar (≤ 779 px). `sticky` is also the containing block for the switcher list.
 * The icon controls, gap and padding are px so larger text never squeezes the switcher: at a
 * 32 px root on a 390 px phone they take 3 × 44 + 3 × 8 + 2 × 8 = 172 px, leaving 218 px.
 */
export function TopBar({ profile }: { profile: ShellProfile }) {
  const active = activeNavKey(usePathname() ?? "");

  return (
    <header className="sticky top-0 z-30 flex min-h-14 items-center gap-[8px] border-b border-hs-border bg-hs-surface px-[8px] wide:hidden">
      <Link
        href="/app"
        aria-label="FlockNerd home"
        className={`flex size-[44px] shrink-0 items-center justify-center rounded-xl ${FOCUS_RING}`}
      >
        <LogoMark size={32} />
      </Link>
      <div className="min-w-0 flex-1">
        <FlockSwitcher variant="bar" />
      </div>
      <NotificationsLink variant="icon" active={active === "notifications"} />
      {/* The app's own profile (not Clerk's), so an Edit profile change shows here after the refresh. */}
      <Link
        href="/app/settings"
        aria-label="Settings"
        aria-current={active === "settings" ? "page" : undefined}
        className={`flex size-[44px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-hs-hero font-display text-[1.125rem] font-extrabold text-hs-hero-text ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        {profile.image ? (
          // Unoptimized: a stored photo may be on a host the image optimizer isn't configured for.
          <Image
            src={profile.image}
            alt=""
            width={44}
            height={44}
            unoptimized
            className="size-[44px] rounded-full object-cover"
          />
        ) : (
          <span aria-hidden="true">{profile.initial}</span>
        )}
      </Link>
    </header>
  );
}
