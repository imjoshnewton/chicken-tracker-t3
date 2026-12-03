"use client";

import { trpc } from "@utils/trpc";
import Link from "next/link";
import { LuBell } from "react-icons/lu";
import { badgeText, unreadCount } from "../../lib/shell/nav";
import { COLOR_TRANSITION, FOCUS_RING, NavPill } from "./NavPill";

const HREF = "/app/notifications";

function Badge({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex min-h-[1.375rem] min-w-[1.375rem] shrink-0 items-center justify-center rounded-full bg-hs-hero-warm px-1.5 text-xs font-bold tabular-nums text-hs-hero-on-warm ${className}`}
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
        trailing={text ? <Badge text={text} /> : null}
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
      {text ? <Badge text={text} className="absolute -right-0.5 -top-0.5" /> : null}
    </Link>
  );
}
