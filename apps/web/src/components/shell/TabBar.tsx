"use client";

import { primaryNav, type NavKey } from "../../lib/shell/nav";
import { useCurrentFlock } from "./CurrentFlockProvider";
import { NavPill } from "./NavPill";
import { PRIMARY_ICONS } from "./Sidebar";

/** Floating phone-width tab bar (≤ 779 px). */
export function TabBar({ active }: { active: NavKey | null }) {
  const { current } = useCurrentFlock();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-40 flex min-h-16 items-center gap-1 rounded-[32px] border border-hs-border bg-hs-surface px-2 shadow-bar wide:hidden"
    >
      {primaryNav(current?.id ?? null).map(item => (
        <NavPill
          key={item.key}
          variant="tab"
          href={item.href}
          label={item.label}
          icon={PRIMARY_ICONS[item.key]}
          active={active === item.key}
        />
      ))}
    </nav>
  );
}
