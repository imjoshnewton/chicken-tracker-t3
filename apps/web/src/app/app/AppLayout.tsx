"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Toaster } from "react-hot-toast";

import { inferRouterOutputs } from "@trpc/server";
import { trpc } from "@utils/trpc";
import type { Appearance } from "@flocknerd/shared";
import { AppRouter } from "src/server/trpc/router/_app";
import { AddDialogProvider } from "../../components/homestead/add/AddDialogProvider";
import { ChoreCompletionsProvider } from "../../components/homestead/today/ChoreCompletionsProvider";
import { AppearanceProvider } from "../../components/shell/AppearanceProvider";
import { CurrentFlockProvider } from "../../components/shell/CurrentFlockProvider";
import { LegacyPage } from "../../components/shell/LegacyPage";
import { LogoMark } from "../../components/shell/LogoMark";
import { COLOR_TRANSITION, FOCUS_RING } from "../../components/shell/NavPill";
import { Sidebar, SignOutButton } from "../../components/shell/Sidebar";
import { TabBar } from "../../components/shell/TabBar";
import { TopBar } from "../../components/shell/TopBar";
import { activeNavKey, isHomesteadPath } from "../../lib/shell/nav";
import type { ShellFlock } from "../../lib/shell/current-flock";
import type { ShellProfile } from "../../lib/shell/profile";

type RouterOutput = inferRouterOutputs<AppRouter>;

/** The content container, the same with or without the legacy island. */
const CONTENT =
  "max-w-[1080px] pb-[calc(5rem+16px+env(safe-area-inset-bottom))] wide:p-8 wide:pb-8";
type GetUserNotifications = RouterOutput["auth"]["getUserNotifications"];

/**
 * The Homestead shell: sidebar at ≥ 780 px, top bar + floating tab bar below. Legacy pages render
 * inside a light island and keep their own <main>; Homestead pages (Today, Trends, History) get
 * the same content container without the island. The shell's content region is a plain div.
 */
export default function AppLayout({
  children,
  initialNotifications,
  onboardingActive = false,
  flocks,
  profile,
  defaultFlockId,
  initialCookieFlockId,
  initialAppearance,
}: {
  children: React.ReactNode;
  initialNotifications: GetUserNotifications;
  onboardingActive?: boolean;
  flocks: ShellFlock[];
  profile: ShellProfile;
  defaultFlockId: string | null;
  initialCookieFlockId: string | null;
  initialAppearance: Appearance;
}) {
  const pathname = usePathname() ?? "";
  const active = activeNavKey(pathname);
  const homestead = isHomesteadPath(pathname);

  // Seeds the cache the notification links read.
  trpc.auth.getUserNotifications.useQuery(undefined, {
    initialData: initialNotifications,
  });

  return (
    <AppearanceProvider initial={initialAppearance}>
      <Suspense>
        <CurrentFlockProvider
          flocks={flocks}
          defaultFlockId={defaultFlockId}
          initialCookieFlockId={initialCookieFlockId}
        >
          <ChoreCompletionsProvider>
            <AddDialogProvider>
              <Toaster position="top-right" />
              {onboardingActive ? (
                <div className="flex min-h-dvh flex-col">
                  <div className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-hs-border bg-hs-surface px-2">
                    {/* A full load, not a client navigation: the server guard runs again and keeps an unfinished
                        onboarding on its route. */}
                    <a
                      href="/app"
                      aria-label="FlockNerd home"
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${FOCUS_RING}`}
                    >
                      <LogoMark size={32} />
                    </a>
                    <div className="shrink-0">
                      <SignOutButton
                        className={`flex min-h-11 items-center rounded-[22px] px-3.5 text-[0.9375rem] font-medium text-hs-text-accent hover:bg-hs-bg ${FOCUS_RING} ${COLOR_TRANSITION}`}
                      />
                    </div>
                  </div>
                  {/* Outside the light island: onboarding follows System / Light / Dark. Each step is its own <main>. */}
                  <div className="flex min-w-0 flex-1 flex-col">{children}</div>
                </div>
              ) : (
                <>
                  <a
                    href="#main-content"
                    className={`sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-hs-surface focus:px-4 focus:text-sm focus:font-semibold focus:text-hs-primary ${FOCUS_RING}`}
                  >
                    Skip to content
                  </a>
                  <div className="wide:flex">
                    <Sidebar active={active} />
                    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
                      <TopBar profile={profile} />
                      {/* Grid so the light island stretches to the bottom of short pages. */}
                      <div
                        id="main-content"
                        tabIndex={-1}
                        className="grid flex-1 grid-cols-[minmax(0,1fr)] focus:outline-none"
                      >
                        {homestead ? (
                          <div className={CONTENT}>{children}</div>
                        ) : (
                          <LegacyPage>
                            <div className={CONTENT}>{children}</div>
                          </LegacyPage>
                        )}
                      </div>
                    </div>
                  </div>
                  <TabBar active={active} />
                </>
              )}
            </AddDialogProvider>
          </ChoreCompletionsProvider>
        </CurrentFlockProvider>
      </Suspense>
    </AppearanceProvider>
  );
}
