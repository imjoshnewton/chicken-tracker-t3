import type { ReactNode } from "react";

import Link from "next/link";

import { FOCUS_RING_ON_HERO } from "../homestead/ui/Buttons";
import { ChickenMark } from "../shell/ChickenMark";

/**
 * Sign in and sign up: the teal brand panel beside the form column from `wide`, and a 400 px banner above it below.
 * The panel keeps its hero fill in Light and Dark. The form supplies the page's one `h1`, `id="auth-title"`.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-wrap content-start wide:flex-nowrap">
      <header className="flex min-h-[25rem] min-w-0 flex-[1_1_420px] flex-col items-center justify-center gap-[18px] rounded-b-[36px] bg-hs-hero px-6 py-10 text-center text-hs-hero-text wide:min-h-0 wide:rounded-none wide:p-12">
        <Link href="/" aria-label="FlockNerd home" className={`rounded-2xl ${FOCUS_RING_ON_HERO}`}>
          <ChickenMark width={170} height={220} className="h-[142px] w-[110px] wide:h-[220px] wide:w-[170px]" />
        </Link>
        <p className="min-w-0 font-display text-[2.75rem] font-extrabold leading-[2.75rem] wide:text-[4rem] wide:leading-[4rem]">
          FlockNerd
        </p>
        <p className="min-w-0 text-base text-hs-hero-muted wide:text-xl">Flock stats for nerds</p>
      </header>
      <main
        aria-labelledby="auth-title"
        className="flex min-w-0 flex-[1_1_420px] items-center justify-center px-8 py-12"
      >
        <div className="flex w-full min-w-0 max-w-[400px] flex-col gap-3">{children}</div>
      </main>
    </div>
  );
}
