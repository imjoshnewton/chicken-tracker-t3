import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Stack } from "expo-router";

import { AddSheetProvider } from "../../providers/AddSheetProvider";
import { ChoreCompletionsProvider } from "../../providers/ChoreCompletionsProvider";
import { CurrentFlockProvider } from "../../providers/CurrentFlockProvider";

export default function AppLayout() {
  return (
    <CurrentFlockProvider>
      {/* Pending chore completions live at app level: they survive navigation and every screen sees them. */}
      <ChoreCompletionsProvider>
        {/* Sheets portal to the nearest provider, so (app) sheets render where the current-flock context exists. */}
        <BottomSheetModalProvider>
          <AddSheetProvider>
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
            </Stack>
          </AddSheetProvider>
        </BottomSheetModalProvider>
      </ChoreCompletionsProvider>
    </CurrentFlockProvider>
  );
}
