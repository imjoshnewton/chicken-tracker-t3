import { Stack } from "expo-router";

import { AuthSignalProvider } from "../../components/shell/OnboardingGate";

export default function OnboardingLayout() {
  return (
    <AuthSignalProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthSignalProvider>
  );
}
