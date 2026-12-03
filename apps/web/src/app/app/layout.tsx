import { currentUsr } from "@lib/auth";
import { appEntryRedirect, isOnboardingPath } from "@lib/onboarding";
import { auth } from "@clerk/nextjs/server";
import { needsOnboarding, parseAppearance } from "@flocknerd/shared";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { APPEARANCE_COOKIE, FLOCK_COOKIE } from "../../lib/shell/cookies";
import { toShellFlocks } from "../../lib/shell/current-flock";
import { shellProfile } from "../../lib/shell/profile";
import * as flocksService from "../../services/flocks.service";
import { getServerClient } from "../_trpc/serverClient";
import AppLayout from "./AppLayout";
import { TrpcProvider } from "./Provider";

export const metadata = {
  title: "FlockNerd - Egg-ceptional Insights",
  description: "Flock Stats for Nerds",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUsr();
  const pathname = (await headers()).get("x-pathname") ?? "/app";
  const onboardingActive = isOnboardingPath(pathname);
  // The spec's rule: unfinished, and either no active (non-deleted) flock or an onboarding already started.
  // Established users whose rows predate the onboarding columns have flocks and no timestamps, so they stay out.
  // A completed onboarding never needs the count (needsOnboarding is false regardless).
  const activeFlocks = user.onboardingCompletedAt ? 0 : await flocksService.countActiveUserFlocks(user.id);
  const to = appEntryRedirect({
    needsOnboarding: needsOnboarding(user, activeFlocks),
    onOnboardingRoute: onboardingActive,
  });
  if (to) redirect(to);

  const authRes = await auth();
  const serverClient = getServerClient(authRes);
  const notifications = onboardingActive
    ? []
    : await serverClient.auth.getUserNotifications();
  const flocks = onboardingActive
    ? []
    : toShellFlocks(await flocksService.getUserFlocks(user.id));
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
