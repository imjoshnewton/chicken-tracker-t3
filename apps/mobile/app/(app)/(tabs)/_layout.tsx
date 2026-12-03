import { Tabs } from "expo-router";

import { FloatingTabBar } from "../../../components/ui";
import { useAddSheet } from "../../../providers/AddSheetProvider";
import { trpc } from "../../../lib/trpc";
import { useTheme } from "../../../providers/ThemeProvider";

export default function TabLayout() {
  const { colors, type } = useTheme();
  const { open } = useAddSheet();

  const { data: unread } = trpc.auth.getUserUnreadNotifications.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const unreadCount = unread?.length ?? 0;

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} onAdd={open} />}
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
      <Tabs.Screen name="logs" options={{ title: "Logs", tabBarAccessibilityLabel: "Logs" }} />
      <Tabs.Screen name="expenses" options={{ title: "Expenses", tabBarAccessibilityLabel: "Expenses" }} />
      <Tabs.Screen
        name="settings"
        options={{ title: "Settings", tabBarAccessibilityLabel: "Settings", tabBarBadge: unreadCount > 0 ? unreadCount : undefined }}
      />
    </Tabs>
  );
}
