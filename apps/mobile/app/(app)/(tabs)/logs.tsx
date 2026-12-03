import React from "react";
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl, TouchableOpacity, Alert } from "react-native";
import * as Haptics from "expo-haptics";
import { Swipeable } from "react-native-gesture-handler";
import { Icon, useTabBarInset } from "../../../components/ui";
import { dateOnlyToLocalDate } from "@flocknerd/shared";
import { format } from "date-fns";
import { trpc } from "../../../lib/trpc";
import { colors } from "../../../constants/Colors";
import { showErrorToast } from "../../../lib/toast";
import LogEggsModal from "../../../components/LogEggsModal";
import { useCurrentFlock } from "../../../providers/CurrentFlockProvider";

function SwipeableLogRow({ item, onDelete }: { item: any; onDelete: (id: string) => void }) {
  const swipeableRef = React.useRef<Swipeable>(null);
  // `date` is a calendar day (YYYY-MM-DD); parse it as local, not UTC.
  const logDate = dateOnlyToLocalDate(item.date);

  const renderRightActions = () => (
    <TouchableOpacity
      style={styles.deleteAction}
      onPress={() => {
        swipeableRef.current?.close();
        Alert.alert("Delete Log", `Delete ${item.count} egg log from ${format(logDate, "MMM d")}?`, [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: () => onDelete(item.id) },
        ]);
      }}
    >
      <Icon name="trash" size={22} color={colors.white} />
    </TouchableOpacity>
  );

  return (
    <Swipeable ref={swipeableRef} renderRightActions={renderRightActions} overshootRight={false}>
      <View style={styles.row} accessibilityLabel={`${item.count} eggs on ${format(logDate, "MMMM d")}`} accessibilityActions={[{ name: "delete", label: "Delete" }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "delete") onDelete(item.id); }}>
        <View style={styles.rowLeft}>
          <Text style={styles.dayNum}>{format(logDate, "d")}</Text>
          <Text style={styles.monthLabel}>{format(logDate, "MMM")}</Text>
        </View>
        <View style={styles.rowRight}>
          <Text style={styles.count}>{item.count} eggs</Text>
        </View>
      </View>
    </Swipeable>
  );
}

export default function LogsScreen() {
  const inset = useTabBarInset();
  const [showLogEggs, setShowLogEggs] = React.useState(false);
  const { flock: currentFlock, beginSave } = useCurrentFlock();
  const utils = trpc.useContext();

  const {
    data,
    isLoading,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = trpc.logs.getLogs.useInfiniteQuery(
    {},
    {
      getNextPageParam: (lastPage, allPages) =>
        lastPage.length >= 25 ? allPages.length + 1 : undefined,
      initialCursor: 1,
    },
  );

  const allLogs = data?.pages.flatMap((page) => page) ?? [];

  const defaultFlock = currentFlock;
  const { data: defaultFlockDetail } = trpc.flocks.getFlock.useQuery(
    { flockId: defaultFlock?.id ?? "" },
    { enabled: !!defaultFlock },
  );
  const breeds = defaultFlockDetail?.breeds?.filter((b) => !b.deleted) ?? [];

  const deleteLog = trpc.logs.deleteLog.useMutation();
  // Ids with a delete in flight, so a second swipe on the same row sends nothing.
  const deletingIds = React.useRef(new Set<string>());

  const handleDelete = async (id: string) => {
    if (deletingIds.current.has(id)) return;
    deletingIds.current.add(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Flock switching is blocked until the delete and the refresh after it have settled.
    const release = beginSave();
    try {
      await deleteLog.mutateAsync({ id });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await Promise.all([
        utils.logs.getLogs.invalidate(),
        utils.stats.getStats.invalidate(),
        utils.stats.getDailyTotals.invalidate(),
      ]);
    } catch {
      showErrorToast("Failed to delete log");
    } finally {
      deletingIds.current.delete(id);
      release();
    }
  };

  if (isLoading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>;
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={allLogs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} tintColor={colors.primary} />}
        contentContainerStyle={[styles.list, { paddingBottom: inset.fabContentPaddingBottom }]}
        renderItem={({ item }) => <SwipeableLogRow item={item} onDelete={handleDelete} />}
        ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyText}>No egg logs yet</Text></View>}
        onEndReached={() => { if (hasNextPage) fetchNextPage(); }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={isFetchingNextPage ? <ActivityIndicator style={{ paddingVertical: 16 }} color={colors.primary} /> : null}
      />
      {defaultFlock && (
        <TouchableOpacity style={[styles.fab, { bottom: inset.fabBottom }]} onPress={() => setShowLogEggs(true)} activeOpacity={0.8} accessibilityLabel="Log eggs" accessibilityRole="button">
          <Text style={styles.fabPlus}>+</Text>
        </TouchableOpacity>
      )}
      {defaultFlock && (
        <LogEggsModal
          visible={showLogEggs}
          onClose={() => setShowLogEggs(false)}
          flockId={defaultFlock.id}
          breeds={breeds}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  list: { padding: 16, gap: 8 },
  row: { backgroundColor: colors.white, borderRadius: 12, padding: 16, flexDirection: "row", alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  rowLeft: { alignItems: "center", marginRight: 16, minWidth: 44 },
  dayNum: { fontSize: 22, fontWeight: "700", color: colors.gray[700] },
  monthLabel: { fontSize: 12, color: colors.text.muted, textTransform: "uppercase" },
  rowRight: { flex: 1, alignItems: "flex-end", justifyContent: "center" },
  count: { fontSize: 20, fontWeight: "700", color: colors.text.tertiary },
  deleteAction: { backgroundColor: "#dc2626", justifyContent: "center", alignItems: "center", width: 80, borderRadius: 12, marginLeft: 8 },
  empty: { alignItems: "center", paddingTop: 64 },
  emptyText: { fontSize: 16, color: colors.text.muted },
  fab: { position: "absolute", right: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, justifyContent: "center", alignItems: "center", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5 },
  fabPlus: { color: colors.white, fontSize: 30, fontWeight: "300", marginTop: -2 },
});
