import { TrendsScreen } from "../../../components/homestead/trends/TrendsScreen";

export const metadata = {
  title: "FlockNerd - Trends",
  description: "Flock Stats for Nerds",
};

export const runtime = "nodejs";

export default function TrendsPage() {
  return <TrendsScreen />;
}
