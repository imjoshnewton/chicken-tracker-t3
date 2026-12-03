import { Redirect } from "expo-router";

/** Settings is a pushed screen now; this retired tab route only forwards to it. */
export default function SettingsTab() {
  return <Redirect href="/(app)/settings" />;
}
