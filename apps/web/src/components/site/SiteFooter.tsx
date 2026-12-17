import Link from "next/link";

import { APP_STORE_URL, SIGN_IN_HREF, SIGN_UP_HREF } from "../../lib/site/nav";
import { FOCUS_RING_ON_HERO } from "../homestead/ui/Buttons";
import { ChickenMark } from "../shell/ChickenMark";

type FooterLink = { href: string; label: string; external?: boolean };

const GROUPS: { title: string; links: FooterLink[] }[] = [
  {
    title: "FlockNerd",
    links: [
      { href: SIGN_UP_HREF, label: "Start tracking" },
      { href: SIGN_IN_HREF, label: "Sign in" },
      ...(APP_STORE_URL ? [{ href: APP_STORE_URL, label: "Get the iPhone app", external: true }] : []),
    ],
  },
  {
    title: "Read",
    links: [
      { href: "/about", label: "About" },
      { href: "/blog", label: "Blog" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/support", label: "Support" },
      { href: "/privacy", label: "Privacy policy" },
    ],
  },
];

const LINK = `rounded text-[0.9375rem] text-hs-hero-text underline-offset-4 hover:underline ${FOCUS_RING_ON_HERO}`;

/** The teal footer band: the logo and a line about FlockNerd, three link groups, then the year and who makes it. */
export function SiteFooter() {
  return (
    <footer className="mt-[72px] bg-hs-hero text-hs-hero-text">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-9 px-[clamp(16px,2.5vw,32px)] pb-7 pt-12">
        <div className="flex flex-wrap justify-between gap-8">
          <div className="flex max-w-[340px] flex-col gap-3">
            <Link href="/" aria-label="FlockNerd home" className={`flex w-fit items-center gap-3 rounded-xl ${FOCUS_RING_ON_HERO}`}>
              <ChickenMark width={34} height={44} />
              <span className="font-display text-[1.625rem] font-extrabold">
                Flock<span className="text-hs-action">Nerd</span>
              </span>
            </Link>
            <p className="text-[0.9375rem] leading-[22px] text-hs-hero-muted">
              An egg and flock tracker for people who keep chickens, ducks, or quail at home.
            </p>
          </div>
          <div className="flex flex-wrap gap-12">
            {GROUPS.map((group) => (
              <nav key={group.title} aria-label={group.title} className="flex min-w-[130px] flex-col items-start gap-2.5">
                <p className="text-[0.8125rem] font-semibold text-hs-hero-muted">{group.title}</p>
                {group.links.map((link) =>
                  link.external ? (
                    <a key={link.href} href={link.href} className={LINK}>
                      {link.label}
                    </a>
                  ) : (
                    <Link key={link.href} href={link.href} className={LINK}>
                      {link.label}
                    </Link>
                  ),
                )}
              </nav>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-hs-hero-divider pt-5 text-[0.8125rem] text-hs-hero-muted">
          <p>© {new Date().getFullYear()} FlockNerd</p>
          <p>Made by one chicken keeper in Pennsylvania</p>
        </div>
      </div>
    </footer>
  );
}
