import type { Notification } from "@lib/db/schema-postgres";
import Link from "next/link";
import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { trpc } from "@utils/trpc";
import { Button } from "@components/ui/button";

export default function NotificationActionButtons({
  notification,
  isOpen,
  index,
  mode = "panel",
  closeMenu,
}: {
  notification: Notification;
  isOpen: boolean;
  index: number;
  mode?: "panel" | "page";
  closeMenu?: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const linkRef = useRef<HTMLAnchorElement | null>(null);
  const isPanel = mode === "panel";

  useEffect(() => {
    if (!isPanel) return;
    if (isOpen && index === 0) {
      if (!notification.read && buttonRef.current) {
        buttonRef.current.focus();
      } else if (linkRef.current) {
        linkRef.current.focus();
      }
    }
  }, [isPanel, isOpen, index, notification.read]);

  const utils = trpc.useUtils();
  const { mutate: markNotificationAsRead, isPending } =
    trpc.auth.markNotificationasRead.useMutation({
      onSuccess() {
        void utils.auth.getUserNotifications.invalidate();
      },
      onError() {
        toast.error("Couldn't mark it read. Try again.");
      },
    });

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <Button
        variant="outline"
        ref={buttonRef}
        className={`h-auto min-h-11 ${
          notification.read
            ? "rounded border border-gray-700 px-3 py-1 font-normal text-gray-700 opacity-70"
            : "rounded border border-gray-700 px-3 py-1 font-normal text-gray-700 transition-all hover:border-slate-200 hover:bg-slate-200"
        }`}
        onClick={() => {
          markNotificationAsRead({ id: notification.id });
          closeMenu?.();
        }}
        disabled={!!notification.read || isPending}
      >
        {isPending ? "Marking…" : "Mark as read"}
      </Button>
      <Button
        asChild
        variant="ghost"
        className="h-auto min-h-11 rounded bg-secondary px-3 py-1 text-white transition-all hover:bg-secondary/80 hover:text-white"
      >
        <Link
          ref={linkRef}
          href={notification.link}
          onClick={() => {
            markNotificationAsRead({ id: notification.id });
            closeMenu?.();
          }}
        >
          {notification.action}
        </Link>
      </Button>
    </div>
  );
}
