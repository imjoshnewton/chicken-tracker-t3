import { HistoryScreen } from "../../../components/homestead/history/HistoryScreen";

export const metadata = {
  title: "FlockNerd - History",
  description: "Flock Stats for Nerds",
};

export const runtime = "nodejs";

export default function HistoryPage() {
  return <HistoryScreen />;
}
