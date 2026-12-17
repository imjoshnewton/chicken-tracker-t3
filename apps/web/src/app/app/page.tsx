import { TodayScreen } from "../../components/homestead/today/TodayScreen";

export const metadata = {
  title: "Today",
  description: "Flock Stats for Nerds",
};

export const runtime = "nodejs";

export default function TodayPage() {
  return <TodayScreen />;
}
