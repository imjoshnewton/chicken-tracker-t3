import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NotificationRow } from "../../components/notifications/NotificationRow";
import { Card, PushedHeader, ScreenColumn, SectionHeader, StateCard } from "../../components/ui";
import { useIsWide } from "../../hooks/useIsWide";
import { useTodayOnFocus } from "../../hooks/useToday";
import { createDeleteRunner, isAlreadyDeleted } from "../../lib/historyFeed";
import { groupNotifications, type NotificationRowView } from "../../lib/notifications";
import { refreshAfterNotificationRead } from "../../lib/refresh";
import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";

type MarkRead = { key: string };

export default function NotificationsScreen() {
  const { colors, type } = useTheme();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const wide = useIsWide();
  const today = useTodayOnFocus();
  const utils = trpc.useUtils();

  const query = trpc.auth.getUserNotifications.useQuery();
  const markRead = trpc.auth.markNotificationasRead.useMutation();

  // The runner lives as long as the screen; its deps read the latest mutation and utils through a ref.
  const deps = useRef({ markRead, utils });
  deps.current = { markRead, utils };
  const [runner] = useState(() =>
    createDeleteRunner<MarkRead>({
      // A notification deleted since the list loaded answers NOT_FOUND: nothing to mark, so no toast; the
      // refresh still runs and drops it from the list.
      send: async ({ key }) => {
        try {
          await deps.current.markRead.mutateAsync({ id: key });
        } catch (e) {
          if (!isAlreadyDeleted(e)) throw e;
        }
      },
      // Notification reads aren't flock-scoped saves.
      beginSave: () => () => {},
      onConfirmed: () => {},
      // The dot clears only from the re-read list.
      refresh: () => refreshAfterNotificationRead(deps.current.utils),
      onError: () => showErrorToast("Couldn't mark as read."),
    }),
  );
  // `inFlight` isn't state; bump this so rows re-render when a read starts and ends.
  const [, setMarkingTick] = useState(0);

  const markAsRead = (id: string) => {
    // A second tap while the first is in flight sends nothing.
    if (runner.inFlight(id)) return;
    const done = runner.run({ key: id });
    setMarkingTick((t) => t + 1);
    void done.finally(() => setMarkingTick((t) => t + 1));
  };

  // Set when View pushes a screen, so a second tap before the push lands doesn't push twice; cleared when this
  // screen is focused again.
  const navigating = useRef(false);
  useFocusEffect(
    useCallback(() => {
      navigating.current = false;
    }, []),
  );

  const onView = (row: NotificationRowView) => {
    // Captured at tap: the row's id, unread state and route.
    const { id, unread, target } = row;
    if (target === null || navigating.current) return;
    navigating.current = true;
    router.push(target);
    if (unread) markAsRead(id);
  };

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const items = query.data;
  let body: React.ReactNode;
  if (items === undefined) {
    body =
      query.isError && !query.isFetching ? (
        <StateCard
          message="Couldn't load notifications."
          actionLabel="Try again"
          onAction={() => void query.refetch()}
        />
      ) : (
        <StateCard message="Loading notifications" loading />
      );
  } else {
    const groups = groupNotifications(items, today);
    body =
      groups.length === 0 ? (
        <Card>
          <Text style={[type.body, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            No notifications yet
          </Text>
        </Card>
      ) : (
        groups.map((group) => (
          <View key={group.key} style={styles.section}>
            <SectionHeader title={group.title} note={group.unreadLabel} />
            <Card padded={false} style={styles.card}>
              {group.rows.map((row, index) => (
                <NotificationRow
                  key={row.id}
                  view={row}
                  divider={index < group.rows.length - 1}
                  marking={runner.inFlight(row.id)}
                  onView={() => onView(row)}
                  onMarkRead={() => markAsRead(row.id)}
                />
              ))}
            </Card>
          </View>
        ))
      );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenColumn wideMaxWidth={760} style={[styles.column, { paddingTop: 24 + top }]}>
          <PushedHeader showBack={!wide} title="Notifications" />
          {body}
        </ScreenColumn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  section: { gap: 6 },
  card: { paddingHorizontal: 14 },
});
