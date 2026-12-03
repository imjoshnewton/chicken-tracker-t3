"use client";

import { useState } from "react";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MdLogout, MdManageAccounts } from "react-icons/md";

import { useClerk, useUser } from "@clerk/nextjs";

import { Button } from "@components/ui/button";

import { clearCookie, FLOCK_COOKIE } from "../../lib/shell/cookies";
import { selectedFlockStore } from "../../lib/shell/selected-flock-store";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@components/ui/popover";

function initialsFromName(name?: string | null, email?: string | null) {
  const fallback = email?.[0]?.toUpperCase() ?? "U";

  if (!name) {
    return fallback;
  }

  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return initials || fallback;
}

export function AccountMenu({
  align = "end",
  showName = false,
  inShell = false,
}: {
  align?: "start" | "center" | "end";
  showName?: boolean;
  /** Inside the app shell: 44 px trigger and items, no popover animation under reduced motion. */
  inShell?: boolean;
}) {
  const router = useRouter();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const fullName = user?.fullName ?? "FlockNerd user";
  const email = user?.primaryEmailAddress?.emailAddress ?? null;
  const initials = initialsFromName(user?.fullName, email);
  // In the shell the trigger is a fixed 44 px icon box that does not grow with text size.
  const avatarSize = inShell ? "size-[40px]" : "h-10 w-10";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className={
            inShell
              ? "size-[44px] shrink-0 rounded-full p-0 text-white hover:bg-slate-400/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hs-primary"
              : "h-auto rounded-full px-1 py-1 text-white hover:bg-slate-400/10 hover:text-white"
          }
          aria-label="Open account menu"
        >
          <span className="flex items-center gap-3">
            {showName ? <span className="hidden text-sm font-semibold md:inline">{fullName}</span> : null}
            {user?.imageUrl ? (
              <Image
                src={user.imageUrl}
                alt={fullName}
                width={40}
                height={40}
                className={`${avatarSize} rounded-full border-2 border-white object-cover`}
              />
            ) : (
              <span className={`flex ${avatarSize} items-center justify-center overflow-hidden rounded-full border-2 border-white bg-secondary font-semibold text-white`}>
                {initials}
              </span>
            )}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className={`w-72 rounded-2xl border-none bg-hs-bg p-2 text-primary shadow-2xl${
          inShell ? " motion-reduce:!animate-none motion-reduce:!transition-none" : ""
        }`}
      >
        <div className="rounded-xl px-3 py-3">
          <p className="text-sm font-semibold">{fullName}</p>
          {email ? <p className="mt-1 text-xs text-primary/70">{email}</p> : null}
        </div>
        <div className="my-1 h-px bg-primary/10" />
        <Button
          asChild
          variant="ghost"
          className={`h-auto w-full justify-start rounded-xl px-3 py-2 text-sm font-medium text-primary hover:bg-primary/5 hover:text-primary${
            inShell ? " min-h-11" : ""
          }`}
        >
          <Link href="/app/settings">
            <MdManageAccounts className="text-lg" />
            Account settings
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={`h-auto w-full justify-start rounded-xl px-3 py-2 text-left text-sm font-medium text-primary hover:bg-primary/5 hover:text-primary${
            inShell ? " min-h-11" : ""
          }`}
          disabled={isSigningOut}
          onClick={async () => {
            setIsSigningOut(true);

            try {
              // The next person on this browser starts on their own default flock.
              clearCookie(FLOCK_COOKIE);
              selectedFlockStore.clear();
              await signOut({
                redirectUrl: "/",
              });
              router.replace("/");
            } finally {
              setIsSigningOut(false);
            }
          }}
        >
          <MdLogout className="text-lg" />
          {isSigningOut ? "Signing out..." : "Sign out"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
