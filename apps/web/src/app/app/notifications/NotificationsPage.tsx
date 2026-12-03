"use client";

import { trpc } from "@utils/trpc";
import { Button } from "@components/ui/button";
import NotificationsList from "../NotificationsList";

export default function NotificationsPage() {
  const { data, isPending, isError, refetch } =
    trpc.auth.getUserNotifications.useQuery();

  return (
    <main className="max-w-[760px] px-4 wide:px-0">
      <h1 className="mb-4 font-display text-[1.375rem] font-semibold text-hs-text">
        Notifications
      </h1>
      {isPending ? (
        <p className="text-hs-text-accent" role="status">
          Loading notifications…
        </p>
      ) : isError ? (
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-hs-text">Couldn&apos;t load notifications.</p>
          <Button
            variant="outline"
            className="h-auto min-h-11 px-4"
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </div>
      ) : data.length === 0 ? (
        <p className="text-hs-text-accent">No notifications to display.</p>
      ) : (
        <NotificationsList
          mode="page"
          notifications={data}
          notificationsOpen
        />
      )}
    </main>
  );
}
