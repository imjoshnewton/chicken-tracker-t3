import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";

import { parseAppearance } from "@flocknerd/shared";

import { AppearanceProvider } from "../../components/shell/AppearanceProvider";
import { SiteFooter } from "../../components/site/SiteFooter";
import { SiteHeader } from "../../components/site/SiteHeader";
import { APPEARANCE_COOKIE } from "../../lib/shell/cookies";

/**
 * The signed-in user, or null. The middleware skips URLs that end in a file extension, and the gallery's image pages
 * do (`/ai-images/<name>.png`); there auth() throws because clerkMiddleware didn't run. Those pages show the
 * signed-out header rather than failing.
 */
async function signedInUserId(): Promise<string | null> {
  try {
    return (await auth()).userId;
  } catch {
    return null;
  }
}

/**
 * The public site's frame. It follows the appearance the app saved (Light, Dark or System), like sign-in does; the
 * teal hero, footer and sign-up bands keep their fill in both.
 *
 * shrink-0: from lg up the root body is a fixed-height flex column, and without it the page ground stops at the fold.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [userId, jar] = await Promise.all([signedInUserId(), cookies()]);

  return (
    <AppearanceProvider initial={parseAppearance(jar.get(APPEARANCE_COOKIE)?.value)} className="flex shrink-0 flex-col">
      <SiteHeader signedIn={!!userId} />
      {/* p-0: globals.scss pads every <main>; the pages set their own gutters. */}
      <main className="flex-1 p-0">{children}</main>
      <SiteFooter />
    </AppearanceProvider>
  );
}
