/** The Notifications header's subtitle: "2 unread", or "All read". */
export function notificationsSubtitle(unread: number): string {
  return unread > 0 ? `${unread} unread` : "All read";
}

/**
 * A row's button names ("View: …", "Mark read: …", so each contains its visible text): View when its link names a page in the app (opening it marks the row read), else Mark
 * read while it is unread. A read row without a link has no button.
 */
export function rowLabels(row: { title: string; target: string | null; unread: boolean }): {
  view: string | null;
  markRead: string | null;
} {
  return {
    view: row.target ? `View: ${row.title}` : null,
    markRead: row.unread && !row.target ? `Mark read: ${row.title}` : null,
  };
}

export { markAllRead } from "@flocknerd/shared";
