import { auth } from "@clerk/nextjs/server";

import { SiteFooter } from "../../components/site/SiteFooter";
import { SiteHeader } from "../../components/site/SiteHeader";

/**
 * The public site's frame. It stays light (the `.hs-light` island) until every page under it is rebuilt in the
 * Homestead layout: the remaining 2023 pages have light colours built in, so following Dark now would put them under
 * a dark header. The last step of the site redesign switches this to the app's appearance setting.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();

  return (
    <div className="hs-light flex min-h-dvh shrink-0 flex-col bg-hs-bg font-body text-hs-text">
      <SiteHeader signedIn={!!userId} />
      {/* p-0: globals.scss pads every <main>; the pages set their own gutters. */}
      <main className="flex-1 p-0">{children}</main>
      <SiteFooter />
    </div>
  );
}
