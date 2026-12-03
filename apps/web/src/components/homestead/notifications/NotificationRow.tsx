"use client";

import type { NotificationRowView } from "@flocknerd/shared";
import Link from "next/link";
import { rowLabels } from "../../../lib/screens/notifications";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { OutlineButton } from "../ui/Buttons";

/**
 * One notification: the unread dot, title and message, its time (Today) or day (Earlier), and View when its link
 * names a page in the app, else Mark read while unread. `row.target` is the same-origin path, or null.
 */
export function NotificationRow({
  row,
  onView,
  onMarkRead,
  busy,
}: {
  row: NotificationRowView<string>;
  onView(): void;
  onMarkRead(): void;
  /** Its mark-read is in flight. */
  busy: boolean;
}) {
  const { view, markRead } = rowLabels({ title: row.title, target: row.target, unread: row.unread });
  return (
    <li data-notification-row={row.id} className="flex min-h-[4.25rem] min-w-0 items-center gap-3.5 border-t border-hs-divider py-3">
      {row.unread ? (
        <span className="size-2.5 shrink-0 rounded-full bg-hs-warm">
          <span className="sr-only">Unread</span>
        </span>
      ) : (
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-transparent" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-3.5">
        <div className="flex min-w-0 flex-col min-[480px]:flex-1">
          <p className="min-w-0 text-[0.9375rem] font-semibold text-hs-text [overflow-wrap:anywhere]">{row.title}</p>
          {row.message ? (
            <p className="min-w-0 text-[0.8125rem] text-hs-text-muted [overflow-wrap:anywhere]">{row.message}</p>
          ) : null}
        </div>
        {row.when ? <p className="shrink-0 text-[0.8125rem] tabular-nums text-hs-text-muted">{row.when}</p> : null}
      </div>
      {view && row.target ? (
        <Link
          href={row.target}
          aria-label={view}
          data-notification-control={row.id}
          onClick={onView}
          className={`inline-flex min-h-11 shrink-0 items-center rounded-full bg-hs-surface-muted px-3.5 text-[0.8125rem] font-semibold text-hs-primary ${FOCUS_RING} ${COLOR_TRANSITION}`}
        >
          View
        </Link>
      ) : markRead ? (
        <OutlineButton
          aria-label={markRead}
          data-notification-control={row.id}
          aria-busy={busy || undefined}
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onMarkRead();
          }}
          className="shrink-0"
        >
          Mark read
        </OutlineButton>
      ) : null}
    </li>
  );
}
