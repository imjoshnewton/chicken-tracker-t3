import type { ReactNode } from "react";

import { cookies } from "next/headers";

import { parseAppearance } from "@flocknerd/shared";

import { AppearanceProvider } from "../../components/shell/AppearanceProvider";
import { APPEARANCE_COOKIE } from "../../lib/shell/cookies";

/** Sign in and sign up follow the appearance the app shell saved (Light, Dark or System). */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const value = (await cookies()).get(APPEARANCE_COOKIE)?.value;
  return <AppearanceProvider initial={parseAppearance(value)}>{children}</AppearanceProvider>;
}
