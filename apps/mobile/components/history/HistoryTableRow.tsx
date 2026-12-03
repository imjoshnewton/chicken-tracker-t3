import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { HISTORY_COL as COL } from "../../lib/historyTable";
import type { HistoryTableRow as HistoryTableRowView } from "../../lib/wide";
import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "../ui";
import { confirmDelete } from "./HistoryRow";

type Layout = "columns" | "stacked";

// The action column holds two 44 pt buttons and the 8 pt between them.

type HistoryTableRowProps = {
  row: HistoryTableRowView;
  layout: Layout;
  deleting: boolean;
  /** An edit of this kind is still saving or refreshing: Edit reads as dimmed and does nothing. */
  editBusy: boolean;
  /** The table's last row: rounds the card's bottom corners. */
  last: boolean;
  /** Called once the user has confirmed the delete in the alert. */
  onDelete(): void;
  /** Opens the entry for editing. */
  onEdit(): void;
};

/** One History table row on wide screens: one accessible element for the entry, plus edit and trash buttons. */
export function HistoryTableRow({ row, layout, deleting, editBusy, last, onDelete, onEdit }: HistoryTableRowProps) {
  const { colors } = useTheme();
  const egg = row.tone === "egg";
  const stacked = layout === "stacked";

  const detail = (
    <Text
      style={[styles.muted, { color: colors.textMuted }, !stacked && styles.detail]}
      numberOfLines={1}
      maxFontSizeMultiplier={1.4}
    >
      {row.detail}
    </Text>
  );

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.border },
        last ? [styles.last, { borderBottomColor: colors.border }] : { borderBottomColor: colors.divider },
      ]}
    >
      <View
        accessible
        accessibilityLabel={`${row.spokenDate}, ${row.tag}, ${row.title}, ${row.detail}, ${row.amount}`}
        accessibilityState={{ busy: deleting }}
        style={[styles.entry, deleting && styles.deleting]}
      >
        <Text style={[styles.muted, styles.date, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {row.date}
        </Text>
        <View style={styles.main}>
          <View style={styles.titleLine}>
            <View style={[styles.tag, { backgroundColor: egg ? colors.surfaceMuted : colors.warmMuted }]}>
              <Text
                style={[styles.tagText, { color: egg ? colors.primary : colors.warmText }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
              >
                {row.tag}
              </Text>
            </View>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {row.title}
            </Text>
          </View>
          {stacked ? detail : null}
        </View>
        {stacked ? null : detail}
        <Text
          style={[styles.amount, { color: egg ? colors.primary : colors.warmText }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
        >
          {row.amount}
        </Text>
      </View>
      <View style={styles.actions}>
        <IconButton
          icon="edit"
          size={COL.button}
          disabled={deleting || editBusy}
          accessibilityLabel={`Edit ${row.title}, ${row.spokenDate}`}
          onPress={onEdit}
        />
        <IconButton
          icon="trash"
          size={COL.button}
          loading={deleting}
          accessibilityLabel={`Delete ${row.title}, ${row.spokenDate}`}
          onPress={() => confirmDelete(row, onDelete)}
        />
      </View>
    </View>
  );
}

/**
 * The table's top: the column titles (Date / Entry / Breed or category / Amount) in columns layout, or just the
 * card's rounded top edge when the rows are stacked.
 */
export function HistoryTableHeader({ layout }: { layout: Layout }) {
  const { colors } = useTheme();
  const cap = [styles.cap, { backgroundColor: colors.surface, borderColor: colors.border }];
  if (layout === "stacked") return <View style={[cap, styles.capStacked]} />;
  const label = [styles.headerText, { color: colors.textMuted }];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[cap, styles.header, { borderBottomColor: colors.divider }]}
    >
      <Text style={[label, styles.date]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        Date
      </Text>
      <Text style={[label, styles.main]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        Entry
      </Text>
      <Text style={[label, styles.detail]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        Breed or category
      </Text>
      <Text style={[label, styles.amount]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        Amount
      </Text>
      <View style={styles.actionSpace} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: COL.gap,
    paddingHorizontal: 20,
    paddingVertical: 4,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  last: { borderBottomLeftRadius: 24, borderBottomRightRadius: 24, paddingBottom: 12 },
  entry: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: COL.gap },
  deleting: { opacity: 0.5 },
  date: { width: COL.date },
  main: { flex: 1, minWidth: 0, gap: 2 },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  tag: { borderRadius: 11, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 0 },
  tagText: { fontFamily: fontFamily.bodySemi, fontSize: 12 },
  title: { flexShrink: 1, fontFamily: fontFamily.bodySemi, fontSize: 15 },
  muted: { fontFamily: fontFamily.body, fontSize: 14 },
  // The detail gives way first: it shrinks (and truncates) so the amount never has to.
  detail: { width: COL.detail, flexShrink: 1, minWidth: 0 },
  // Money never truncates: at least 90 pt, wider when the amount needs it.
  amount: {
    minWidth: COL.amount,
    flexShrink: 0,
    textAlign: "right",
    fontFamily: fontFamily.display,
    fontSize: 18,
    fontVariant: ["tabular-nums"],
  },
  cap: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
  },
  capStacked: { height: 12 },
  header: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: COL.gap, borderBottomWidth: 1 },
  headerText: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  actions: { width: COL.action, flexDirection: "row", justifyContent: "space-between", flexShrink: 0 },
  actionSpace: { width: COL.action },
});
