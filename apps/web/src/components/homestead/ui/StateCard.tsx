"use client";

import Link from "next/link";
import { FOCUS_RING } from "../../shell/NavPill";
import { OUTLINE_PILL, OutlineButton } from "./Buttons";
import { Card } from "./Card";

type Action = { label: string; onClick(): void } | { label: string; href: string };

/** An empty, loading-failed or first-run state, with an optional single action. */
export function StateCard({
  title,
  message,
  action,
  busy = false,
}: {
  title?: string;
  message: string;
  action?: Action;
  busy?: boolean;
}) {
  return (
    <Card title={title}>
      <div aria-busy={busy || undefined} className="flex min-w-0 flex-col items-start gap-3.5">
        <p className="min-w-0 text-[0.9375rem] text-hs-text-accent">{message}</p>
        {action ? (
          "href" in action ? (
            <Link href={action.href} className={`${OUTLINE_PILL} ${FOCUS_RING}`}>
              {action.label}
            </Link>
          ) : (
            <OutlineButton onClick={action.onClick} busy={busy}>
              {action.label}
            </OutlineButton>
          )
        ) : null}
      </div>
    </Card>
  );
}
