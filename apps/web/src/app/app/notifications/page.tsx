import { NotificationsScreen } from "../../../components/homestead/notifications/NotificationsScreen";

export const metadata = {
  title: "FlockNerd - Notifications",
  description: "Flock Stats for Nerds",
};

export const runtime = "nodejs";

export default function Page() {
  return <NotificationsScreen />;
}
