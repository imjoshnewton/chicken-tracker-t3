import { currentUsr } from "@lib/auth";
import {
  FLOCK_ONBOARDING_ROUTE,
  isFlockOnboardingComplete,
} from "@lib/onboarding";
import { auth } from "@clerk/nextjs/server";
import { parseAppearance } from "@flocknerd/shared";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { APPEARANCE_COOKIE, FLOCK_COOKIE } from "../../lib/shell/cookies";
import { toShellFlocks } from "../../lib/shell/current-flock";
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
  const isOnboardingRoute = pathname.startsWith(FLOCK_ONBOARDING_ROUTE);
  const onboardingComplete = isFlockOnboardingComplete(user);

  if (!onboardingComplete && !isOnboardingRoute) {
    redirect(FLOCK_ONBOARDING_ROUTE);
  }

  if (onboardingComplete && isOnboardingRoute) {
    redirect(await flocksService.getUserFlockLandingPath(user.id));
  }

  const authRes = await auth();
  const serverClient = getServerClient(authRes);
  const notifications = isOnboardingRoute
    ? []
    : await serverClient.auth.getUserNotifications();
  const flocks = isOnboardingRoute
    ? []
    : toShellFlocks(await flocksService.getUserFlocks(user.id));
  const jar = await cookies();

  return (
    <TrpcProvider>
      <AppLayout
        initialNotifications={notifications}
        onboardingActive={isOnboardingRoute && !onboardingComplete}
        flocks={flocks}
        defaultFlockId={user.defaultFlock ?? null}
        initialCookieFlockId={jar.get(FLOCK_COOKIE)?.value ?? null}
        initialAppearance={parseAppearance(jar.get(APPEARANCE_COOKIE)?.value)}
      >
        {children}
      </AppLayout>
    </TrpcProvider>
  );
}
