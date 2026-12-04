import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Stack } from "expo-router";
import { View } from "react-native";

import { AuthSignalProvider, OnboardingGate } from "../../components/shell/OnboardingGate";
import { Sidebar } from "../../components/shell/Sidebar";
import { useIsWide } from "../../hooks/useIsWide";
import { AddSheetProvider } from "../../providers/AddSheetProvider";
import { ChoreCompletionsProvider } from "../../providers/ChoreCompletionsProvider";
import { CurrentFlockProvider } from "../../providers/CurrentFlockProvider";
import { SidebarSheetsProvider } from "../../providers/SidebarSheetsProvider";
import { useTheme } from "../../providers/ThemeProvider";

// The stack always starts with the tabs, so a deep link to a pushed screen still goes Back to Today.
export const unstable_settings = { initialRouteName: "(tabs)" };

export default function AppLayout() {
  const wide = useIsWide();
  const { colors } = useTheme();
  return (
    // Every query and mutation error reaches the gate's auth signal; a new account goes to onboarding first.
    <AuthSignalProvider>
      <OnboardingGate>
        <CurrentFlockProvider>
          {/* Pending chore completions live at app level: they survive navigation and every screen sees them. */}
          <ChoreCompletionsProvider>
            {/* Sheets portal to the nearest provider, so (app) sheets render where the current-flock context exists. */}
            <BottomSheetModalProvider>
              <AddSheetProvider>
                {/* The sidebar's flock switcher and Add-flock modal live here, so crossing 780 pt never tears them down. */}
                <SidebarSheetsProvider>
                  {/* The Stack stays the second child at every width, so crossing 780 pt never remounts it. */}
                  <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.bg }}>
                    {wide ? <Sidebar /> : null}
                    <View style={{ flex: 1 }}>
                      <Stack>
                        <Stack.Screen
                          name="(tabs)"
                          options={{ headerShown: false, title: "Home" }}
                        />
                        <Stack.Screen
                          name="flocks/[flockId]/index"
                          options={{ headerShown: false, title: "Flock" }}
                        />
                        <Stack.Screen
                          name="flocks/[flockId]/edit"
                          options={{ headerShown: false, title: "Edit flock" }}
                        />
                        <Stack.Screen
                          name="flocks/[flockId]/summary"
                          options={{ headerShown: false, title: "Summary" }}
                        />
                        <Stack.Screen
                          name="notifications"
                          options={{ headerShown: false, title: "Notifications" }}
                        />
                        <Stack.Screen
                          name="settings"
                          options={{ headerShown: false, title: "Settings" }}
                        />
                        <Stack.Screen
                          name="delete-account"
                          options={{ headerShown: false, title: "Delete account" }}
                        />
                      </Stack>
                    </View>
                  </View>
                </SidebarSheetsProvider>
              </AddSheetProvider>
            </BottomSheetModalProvider>
          </ChoreCompletionsProvider>
        </CurrentFlockProvider>
      </OnboardingGate>
    </AuthSignalProvider>
  );
}
