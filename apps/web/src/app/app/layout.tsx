import { currentUsr } from "@lib/auth";
import { appEntryRedirect, isOnboardingPath, normalizeFlockOnboardingContext } from "@lib/onboarding";
import { auth } from "@clerk/nextjs/server";
import { needsOnboarding, parseAppearance } from "@flocknerd/shared";
import { cookies, headers } from "next/headers";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { noIndex } from "@lib/seo";

import { APPEARANCE_COOKIE, FLOCK_COOKIE } from "../../lib/shell/cookies";
import { toShellFlocks } from "../../lib/shell/current-flock";
import { shellProfile } from "../../lib/shell/profile";
import * as flocksService from "../../services/flocks.service";
import { getServerClient } from "../_trpc/serverClient";
import AppLayout from "./AppLayout";
import { TrpcProvider } from "./Provider";

export const metadata: Metadata = {
  // App pages name only the screen ("Today"); the suffix makes "Today | FlockNerd", like the public pages. Pages in
  // this folder that the root template reaches instead get the same suffix from it.
  title: { default: "FlockNerd", template: "%s | FlockNerd" },
  robots: noIndex,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUsr();
  const pathname = (await headers()).get("x-pathname") ?? "/app";
  const onboardingActive = isOnboardingPath(pathname);
  // Unfinished, and either no active (non-deleted) flock, or a started onboarding whose own flock is the only active
  // one. Established users (flocks, no timestamps, or a start from the old onboarding plus other flocks) stay out.
  // One flock read serves the guard and the shell; a completed user on the onboarding route needs neither.
  const completed = Boolean(user.onboardingCompletedAt);
  const flockStates = completed && onboardingActive ? null : await flocksService.getUserFlockStates(user.id);
  const ownFlockId = normalizeFlockOnboardingContext(user.onboardingContext).flock?.flockId;
  const to = appEntryRedirect({
    // A completed user is never sent in (needsOnboarding checks completion first), so no read is missed above.
    needsOnboarding: needsOnboarding(user, {
      activeFlockIds: flockStates?.activeFlockIds ?? [],
      onboardingFlockId: typeof ownFlockId === "string" ? ownFlockId : null,
    }),
    onOnboardingRoute: onboardingActive,
  });
  if (to) redirect(to);

  const authRes = await auth();
  const serverClient = getServerClient(authRes);
  const notifications = onboardingActive
    ? []
    : await serverClient.auth.getUserNotifications();
  const flocks = onboardingActive ? [] : toShellFlocks(flockStates?.flocks ?? []);
  const jar = await cookies();
  // The app's own profile (DB name and photo), so an Edit profile change shows in the shell.
  const profile = shellProfile(
    { name: user.name ?? null, image: user.image ?? null, email: user.email ?? user.primaryEmailAddress?.emailAddress ?? null },
    user.fullName,
  );

  return (
    <TrpcProvider>
      <AppLayout
        initialNotifications={notifications}
        onboardingActive={onboardingActive}
        flocks={flocks}
        profile={profile}
        defaultFlockId={user.defaultFlock ?? null}
        initialCookieFlockId={jar.get(FLOCK_COOKIE)?.value ?? null}
        initialAppearance={parseAppearance(jar.get(APPEARANCE_COOKIE)?.value)}
      >
        {children}
      </AppLayout>
    </TrpcProvider>
  );
}
