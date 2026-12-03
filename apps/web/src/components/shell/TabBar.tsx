"use client";

import { LuPlus } from "react-icons/lu";
import { primaryNav, type NavKey } from "../../lib/shell/nav";
import { useAddDialog } from "../homestead/add/AddDialogProvider";
import { useCurrentFlock } from "./CurrentFlockProvider";
import { COLOR_TRANSITION, FOCUS_RING, NavPill } from "./NavPill";
import { PRIMARY_ICONS } from "./nav-icons";

/** Floating phone-width tab bar (≤ 779 px). */
export function TabBar({ active }: { active: NavKey | null }) {
  const { current } = useCurrentFlock();
  const { openAdd } = useAddDialog();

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
      <button
        type="button"
        aria-label="Add"
        onClick={(event) => openAdd(undefined, event.currentTarget)}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-hs-hero-warm text-hs-hero-on-warm ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        <LuPlus aria-hidden="true" size={22} />
      </button>
    </nav>
  );
}
