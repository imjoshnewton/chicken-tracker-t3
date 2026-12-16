"use client";

import {
  createDeleteRunner,
  groupNotifications,
  notificationPath,
  refreshAfterNotificationRead,
  type NotificationRowView,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { isAlreadyDeleted } from "../../../lib/screens/history-query";
import { markAllRead, notificationsSubtitle } from "../../../lib/screens/notifications";
import { unreadCount } from "../../../lib/shell/nav";
import { OutlineButton } from "../ui/Buttons";
import { Card } from "../ui/Card";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { PageHeader } from "../ui/PageHeader";
import { StateCard } from "../ui/StateCard";
import { useToday } from "../ui/useToday";
import { waitFor } from "../ui/waitFor";
import { NotificationRow } from "./NotificationRow";
import { SkeletonSection } from "../ui/Skeleton";
import { NotificationGroupsSkeleton } from "./NotificationsSkeleton";

const TITLE_ID = "notifications-title";

type MarkRead = { key: string };

/** Notifications at `/app/notifications`: Today and Earlier, View or Mark read per row, and Mark all read. */
export function NotificationsScreen() {
  const today = useToday();
  const utils = trpc.useUtils();
  // Seeded by the shell, so it usually has data on the first render.
  const query = trpc.auth.getUserNotifications.useQuery();
  const markRead = trpc.auth.markNotificationasRead.useMutation();

  // The runner lives as long as the screen; its deps read the latest mutation and utils through a ref.
  const deps = useRef({ markRead, utils });
  deps.current = { markRead, utils };
  const [runner] = useState(() =>
    createDeleteRunner<MarkRead>({
      // A notification deleted since the list loaded answers NOT_FOUND: nothing to mark, so it counts as done
      // and the refresh drops it from the list.
      send: async ({ key }) => {
        try {
          await deps.current.markRead.mutateAsync({ id: key });
        } catch (e) {
          if (!isAlreadyDeleted(e)) throw e;
        }
      },
      // Notification reads aren't flock-scoped saves.
      beginSave: () => () => {},
      onConfirmed: () => {},
      // The dot clears from the re-read list.
      refresh: () => refreshAfterNotificationRead(deps.current.utils),
      onError: () => toast.error("Couldn't mark it read. Try again."),
    }),
  );
  // `inFlight` isn't state; bump this so rows re-render when a read starts and ends.
  const [markingTick, setMarkingTick] = useState(0);
  // Set when a row's Mark read had focus as its read finished: the button goes away with the refresh, so focus
  // moves to the next row's control (`after`, in page order), else to the title.
  const refocusAfterRow = useRef<{ id: string; after: string[] } | null>(null);

  const markOne = (id: string, fromButton = false) => {
    // A second click while the first is in flight sends nothing.
    if (runner.inFlight(id)) return;
    const done = runner.run({ key: id });
    setMarkingTick((t) => t + 1);
    void done
      .then((result) => {
        if (!fromButton || result !== "done") return;
        const control = document.querySelector(`[data-notification-control="${CSS.escape(id)}"]`);
        if (!control || document.activeElement !== control) return;
        const ids = Array.from(document.querySelectorAll<HTMLElement>("[data-notification-row]")).map(
          (li) => li.dataset.notificationRow ?? "",
        );
        refocusAfterRow.current = { id, after: ids.slice(ids.indexOf(id) + 1) };
      })
      .finally(() => setMarkingTick((t) => t + 1));
  };

  // Opening a row marks it read without holding up the navigation.
  const onView = (row: NotificationRowView<string>) => {
    if (row.unread) markOne(row.id);
  };

  // ---------- mark all read ----------

  const [markingAll, setMarkingAll] = useState(false);
  const markingAllRef = useRef(false);
  const markAllButton = useRef<HTMLButtonElement>(null);
  // Set when the button had focus as it finished, so focus moves to the title once the button goes away.
  const refocusTitle = useRef(false);

  const items = query.data;
  const unread = unreadCount(items);

  const onMarkAll = async () => {
    if (markingAllRef.current || !items) return;
    const ids = items.filter((n) => !n.read).map((n) => n.id);
    if (ids.length === 0) return;
    markingAllRef.current = true;
    setMarkingAll(true);
    try {
      const { failed } = await markAllRead(
        ids,
        (id) => deps.current.markRead.mutateAsync({ id }),
        isAlreadyDeleted,
      );
      const hadFocus = document.activeElement === markAllButton.current;
      await refreshAfterNotificationRead(deps.current.utils);
      refocusTitle.current = hadFocus;
      if (failed.length > 0) toast.error("Couldn't mark every notification read. Try again.");
    } finally {
      markingAllRef.current = false;
      setMarkingAll(false);
    }
  };

  const showMarkAll = unread > 0;
  useEffect(() => {
    if (!refocusTitle.current) return;
    if (!showMarkAll) {
      refocusTitle.current = false;
      document.getElementById(TITLE_ID)?.focus();
    } else if (!markingAll) {
      // Something is still unread (a failed row): the button stays, and so does its focus.
      refocusTitle.current = false;
    }
  }, [showMarkAll, markingAll]);

  useEffect(() => {
    const pending = refocusAfterRow.current;
    if (!pending) return;
    const rendered = items?.find((n) => n.id === pending.id);
    if (rendered && !rendered.read) {
      // The list on screen is still the old one; wait for the re-read unless the cache says it's still unread.
      const cached = deps.current.utils.auth.getUserNotifications.getData()?.find((n) => n.id === pending.id);
      if (cached && !cached.read) refocusAfterRow.current = null;
      return;
    }
    refocusAfterRow.current = null;
    for (const next of pending.after) {
      const control = document.querySelector<HTMLElement>(`[data-notification-control="${CSS.escape(next)}"]`);
      if (control) {
        control.focus();
        return;
      }
    }
    document.getElementById(TITLE_ID)?.focus();
  }, [items, markingTick]);

  const groups = useMemo(
    () => (items && today ? groupNotifications(items, today, notificationPath) : null),
    [items, today],
  );

  const header = (
    <PageHeader
      id={TITLE_ID}
      title="Notifications"
      subtitle={items ? notificationsSubtitle(unread) : undefined}
      actions={
        showMarkAll ? (
          <OutlineButton
            ref={markAllButton}
            aria-busy={markingAll || undefined}
            aria-disabled={markingAll || undefined}
            onClick={() => void onMarkAll()}
          >
            Mark all read
          </OutlineButton>
        ) : undefined
      }
    />
  );

  let body: ReactNode;
  const waiting = waitFor([query], "notifications", false, <NotificationGroupsSkeleton />);
  if (waiting) body = waiting;
  else if (today === null || groups === null)
    body = (
      <SkeletonSection label="Loading notifications…">
        <NotificationGroupsSkeleton />
      </SkeletonSection>
    );
  else if (groups.length === 0) body = <StateCard message="No notifications yet." />;
  else
    body = groups.map((group) => (
      <Card key={group.key} title={group.title} meta={group.unreadLabel ?? undefined}>
        <ul className="flex min-w-0 flex-col">
          {group.rows.map((row) => (
            <NotificationRow
              key={row.id}
              row={row}
              busy={runner.inFlight(row.id)}
              onView={() => onView(row)}
              onMarkRead={() => markOne(row.id, true)}
            />
          ))}
        </ul>
      </Card>
    ));

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      {header}
      <div className="flex w-full min-w-0 max-w-[760px] flex-col gap-5">{body}</div>
    </main>
  );
}
