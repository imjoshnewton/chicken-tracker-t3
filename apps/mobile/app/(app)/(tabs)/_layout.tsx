import { Tabs } from "expo-router";

import { FloatingTabBar } from "../../../components/ui";
import { useIsWide } from "../../../hooks/useIsWide";
import { useAddSheet } from "../../../providers/AddSheetProvider";
import { useTheme } from "../../../providers/ThemeProvider";

export default function TabLayout() {
  const { colors, type } = useTheme();
  const { open } = useAddSheet();
  const wide = useIsWide();

  return (
    <Tabs
      tabBar={(props) => (wide ? null : <FloatingTabBar {...props} onAdd={() => open()} />)}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerTitleStyle: type.section,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarAccessibilityLabel: "Today", headerShown: false }} />
      <Tabs.Screen name="trends" options={{ title: "Trends", tabBarAccessibilityLabel: "Trends", headerShown: false }} />
      <Tabs.Screen name="history" options={{ title: "History", tabBarAccessibilityLabel: "History", headerShown: false }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="logs" options={{ href: null }} />
      <Tabs.Screen name="expenses" options={{ href: null }} />
    </Tabs>
  );
}
