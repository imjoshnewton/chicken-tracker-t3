import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";

import { parseAppearance } from "@flocknerd/shared";

import { AppearanceProvider } from "../../components/shell/AppearanceProvider";
import { SiteFooter } from "../../components/site/SiteFooter";
import { SiteHeader } from "../../components/site/SiteHeader";
import { APPEARANCE_COOKIE } from "../../lib/shell/cookies";

/**
 * The public site's frame. It follows the appearance the app saved (Light, Dark or System), like sign-in does; the
 * teal hero, footer and sign-up bands keep their fill in both.
 *
 * shrink-0: from lg up the root body is a fixed-height flex column, and without it the page ground stops at the fold.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [{ userId }, jar] = await Promise.all([auth(), cookies()]);

  return (
    <AppearanceProvider initial={parseAppearance(jar.get(APPEARANCE_COOKIE)?.value)} className="flex shrink-0 flex-col">
      <SiteHeader signedIn={!!userId} />
      {/* p-0: globals.scss pads every <main>; the pages set their own gutters. */}
      <main className="flex-1 p-0">{children}</main>
      <SiteFooter />
    </AppearanceProvider>
  );
}
