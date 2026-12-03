"use client";

import { trpc } from "@utils/trpc";
import Link from "next/link";
import { LuBell } from "react-icons/lu";
import { badgeText, unreadCount } from "../../lib/shell/nav";
import { COLOR_TRANSITION, FOCUS_RING, NavPill } from "./NavPill";

const HREF = "/app/notifications";

const BADGE_SIZE = {
  // Beside the sidebar label: rem, so it grows with the text it sits next to.
  text: "min-h-[1.375rem] min-w-[1.375rem] px-1.5 text-xs",
  // On the fixed 44 px bell: px, so larger text never lets it cover the 22 px icon.
  icon: "min-h-[18px] min-w-[18px] px-[4px] text-[11px] leading-[18px]",
} as const;

function Badge({
  text,
  size,
  className = "",
}: {
  text: string;
  size: keyof typeof BADGE_SIZE;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-hs-hero-warm font-bold tabular-nums text-hs-hero-on-warm ${BADGE_SIZE[size]} ${className}`}
    >
      {text}
    </span>
  );
}

/** Notifications link with the unread badge. The query is seeded by the shell. */
export function NotificationsLink({
  variant,
  active,
}: {
  variant: "sidebar" | "icon";
  active: boolean;
}) {
  const { data } = trpc.auth.getUserNotifications.useQuery();
  const count = unreadCount(data);
  const text = badgeText(count);
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";

  if (variant === "sidebar") {
    return (
      <NavPill
        variant="sidebar"
        href={HREF}
        label="Notifications"
        ariaLabel={label}
        active={active}
        trailing={text ? <Badge text={text} size="text" /> : null}
      />
    );
  }

  return (
    <Link
      href={HREF}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`relative flex size-[44px] shrink-0 items-center justify-center rounded-full ${FOCUS_RING} ${COLOR_TRANSITION} ${
        active ? "bg-hs-hero text-hs-hero-text" : "text-hs-text-accent hover:bg-hs-bg"
      }`}
    >
      <LuBell aria-hidden="true" size={22} />
      {text ? <Badge text={text} size="icon" className="absolute right-[2px] top-[2px]" /> : null}
    </Link>
  );
}
