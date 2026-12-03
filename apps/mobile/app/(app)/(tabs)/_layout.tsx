import { Tabs } from "expo-router";

import { FloatingTabBar } from "../../../components/ui";
import { trpc } from "../../../lib/trpc";
import { useTheme } from "../../../providers/ThemeProvider";

export default function TabLayout() {
  const { colors, type } = useTheme();

  const { data: unread } = trpc.auth.getUserUnreadNotifications.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const unreadCount = unread?.length ?? 0;

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerTitleStyle: type.section,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Flocks", tabBarAccessibilityLabel: "Flocks" }} />
      <Tabs.Screen name="logs" options={{ title: "Logs", tabBarAccessibilityLabel: "Logs" }} />
      <Tabs.Screen name="expenses" options={{ title: "Expenses", tabBarAccessibilityLabel: "Expenses" }} />
      <Tabs.Screen
        name="settings"
        options={{ title: "Settings", tabBarAccessibilityLabel: "Settings", tabBarBadge: unreadCount > 0 ? unreadCount : undefined }}
      />
    </Tabs>
  );
}
