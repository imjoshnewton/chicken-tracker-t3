"use client";

import { AccountMenu } from "@components/auth/AccountMenu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeNavKey } from "../../lib/shell/nav";
import { FlockSwitcher } from "./FlockSwitcher";
import { LogoMark } from "./LogoMark";
import { FOCUS_RING } from "./NavPill";
import { NotificationsLink } from "./NotificationsLink";

/**
 * Phone-width bar (≤ 779 px). `sticky` is also the containing block for the switcher list.
 * The icon controls, gap and padding are px so larger text never squeezes the switcher: at a
 * 32 px root on a 390 px phone they take 3 × 44 + 3 × 8 + 2 × 8 = 172 px, leaving 218 px.
 */
export function TopBar() {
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
      <AccountMenu inShell />
    </header>
  );
}
