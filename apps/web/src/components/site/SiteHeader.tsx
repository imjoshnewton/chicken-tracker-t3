import Link from "next/link";

import { LogoMark } from "../shell/LogoMark";
import { FOCUS_RING } from "../shell/NavPill";
import { SiteNav } from "./SiteNav";

/** The public site's header: the logo on the left, the links and actions on the right, on the page ground. */
export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-[clamp(16px,2.5vw,32px)] py-4">
      <Link href="/" aria-label="FlockNerd home" className={`flex items-center gap-2.5 rounded-xl ${FOCUS_RING}`}>
        <LogoMark size={44} />
        {/* Below 440 px the bar needs the room for the main action and the menu; the link keeps its name. */}
        <span className="font-display text-2xl font-extrabold text-hs-primary [@media(max-width:439px)]:hidden">FlockNerd</span>
      </Link>
      <SiteNav signedIn={signedIn} />
    </header>
  );
}
