import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { AccessibilityInfo, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NotificationRow } from "../../components/notifications/NotificationRow";
import { Card, PillButton, PushedHeader, ScreenColumn, SectionHeader, StateCard } from "../../components/ui";
import { useIsWide } from "../../hooks/useIsWide";
import { useTodayOnFocus } from "../../hooks/useToday";
import { createDeleteRunner, isAlreadyDeleted } from "../../lib/historyFeed";
import {
  createIdGuard,
  groupNotifications,
  markAllGuarded,
  markAllMessage,
  type IdGuard,
  type NotificationRowView,
} from "../../lib/notifications";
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
  // The guard isn't state; bump this so rows re-render whenever an id is claimed or released.
  const [, setMarkingTick] = useState(0);
  // One guard for the screen's life, shared by Mark read, View and Mark all read: an id already in flight is
  // never sent again until its request settles.
  const [guard] = useState<IdGuard>(() => {
    const ids = createIdGuard();
    return {
      tryBegin: (id) => {
        const claimed = ids.tryBegin(id);
        if (claimed) setMarkingTick((t) => t + 1);
        return claimed;
      },
      end: (id) => {
        ids.end(id);
        setMarkingTick((t) => t + 1);
      },
      has: (id) => ids.has(id),
    };
  });

  const markAsRead = (id: string) => {
    // A second tap, or a row Mark all read is sending, sends nothing.
    if (!guard.tryBegin(id)) return;
    void runner.run({ key: id }).finally(() => guard.end(id));
  };

  // One Mark all read at a time (a ref, so a second tap in the same frame is refused too).
  const markingAll = useRef(false);
  const [markingAllShown, setMarkingAllShown] = useState(false);
  const markAll = async (unreadIds: string[]) => {
    if (markingAll.current) return;
    markingAll.current = true;
    setMarkingAllShown(true);
    try {
      const result = await markAllGuarded(
        unreadIds,
        guard,
        (id) => deps.current.markRead.mutateAsync({ id }),
        isAlreadyDeleted,
      );
      await refreshAfterNotificationRead(deps.current.utils);
      const message = markAllMessage(result);
      if (message.toast) showErrorToast(message.toast);
      if (message.announce) AccessibilityInfo.announceForAccessibility(message.announce);
    } finally {
      markingAll.current = false;
      setMarkingAllShown(false);
    }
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
  let unreadIds: string[] = [];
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
    // Only the rows on screen: Mark all read never touches a notification the person hasn't seen listed.
    unreadIds = groups.flatMap((g) => g.rows.filter((r) => r.unread).map((r) => r.id));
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
                  marking={guard.has(row.id)}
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
          <PushedHeader
            showBack={!wide}
            title="Notifications"
            right={
              // Kept while the bulk runs, so the spinner doesn't vanish when a refresh empties the unread list.
              unreadIds.length > 0 || markingAllShown ? (
                <PillButton
                  tone="surface"
                  size="sm"
                  label="Mark all read"
                  loading={markingAllShown}
                  onPress={() => void markAll(unreadIds)}
                />
              ) : null
            }
          />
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
