import { type Notification } from "@lib/db/schema-postgres";
import { MdClose } from "react-icons/md";
import NotificationActionButtons from "./NotifcationActionButtons";

export default function NotificationsList({
  notifications,
  mode = "panel",
  closeMenu,
  notificationsOpen = true,
}: {
  notifications: Notification[];
  mode?: "panel" | "page";
  closeMenu?: () => void;
  notificationsOpen?: boolean;
}) {
  const isPanel = mode === "panel";
  return (
    <div className={isPanel ? "flex h-full flex-col" : "flex flex-col"}>
      {isPanel && (
        <>
          <button
            aria-hidden={!notificationsOpen}
            aria-label="Close notifications menu"
            role="button"
            className="absolute right-3 top-3 flex items-center justify-center rounded p-1 transition-all hover:bg-slate-400/10"
            onClick={closeMenu}
          >
            <MdClose aria-hidden className="text-xl" />
          </button>
          <h3 className="mb-0 self-start text-lg font-semibold text-gray-800">
            Notifications
          </h3>
        </>
      )}
      <ul
        className={`flex flex-col gap-2 ${isPanel ? "overflow-y-scroll" : ""}`}
        aria-live="polite"
      >
        {notifications.map((not, index) => {
          return (
            <li
              key={not.id}
              className={`w-full rounded p-3 text-gray-900 ${
                not.read
                  ? "bg-slate-200/50 opacity-60"
                  : "bg-slate-200 opacity-100"
              }`}
            >
              <h4 className="mb-1 text-sm font-semibold">{not.title}</h4>
              <p className="text-sm">{not.message}</p>
              <NotificationActionButtons
                notification={not}
                mode={mode}
                closeMenu={closeMenu}
                isOpen={notificationsOpen}
                index={index}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
