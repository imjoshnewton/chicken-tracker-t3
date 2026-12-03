import { useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Swipeable } from "react-native-gesture-handler";

import { fontFamily } from "../../constants/theme";
import type { HistoryRowView } from "../../lib/history";
import { useTheme } from "../../providers/ThemeProvider";
import { Icon } from "../ui";
import { pressedStyle } from "../ui/pressed";

type HistoryRowProps = {
  view: HistoryRowView;
  deleting: boolean;
  /** An edit of this kind is still saving or refreshing: Edit reads as busy and does nothing. */
  editBusy: boolean;
  divider: boolean;
  /** Called once the user has confirmed the delete in the alert. */
  onDelete(): void;
  /** Opens the entry for editing. */
  onEdit(): void;
};

/** Asks before deleting a History entry; `onDelete` runs only on "Delete". */
export function confirmDelete(view: { deleteTitle: string; deleteMessage: string }, onDelete: () => void) {
  Alert.alert(view.deleteTitle, view.deleteMessage, [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: onDelete },
  ]);
}

/**
 * An egg log or expense in History. Swipe left (or the VoiceOver actions) for Edit, which opens it, and Delete, which
 * asks, then deletes.
 */
export function HistoryRow({ view, deleting, editBusy, divider, onDelete, onEdit }: HistoryRowProps) {
  const { colors, type } = useTheme();
  const swipe = useRef<Swipeable>(null);
  // The action sits under the row until it is swiped open; VoiceOver reaches delete through the row's action instead.
  const [open, setOpen] = useState(false);
  const egg = view.tone === "egg";

  const confirm = () => {
    swipe.current?.close();
    if (deleting) return;
    confirmDelete(view, onDelete);
  };

  const editOff = deleting || editBusy;

  const startEdit = () => {
    swipe.current?.close();
    if (editOff) return;
    onEdit();
  };

  const renderRightActions = () => (
    <View style={styles.actions}>
      <Pressable
        onPress={startEdit}
        disabled={editOff}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${view.title}`}
        accessibilityState={{ disabled: editOff, busy: editBusy }}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? "auto" : "no-hide-descendants"}
        style={({ pressed }) => [
          styles.action,
          { backgroundColor: colors.primary },
          editOff && styles.deleting,
          pressed && !editOff && pressedStyle.pressed,
        ]}
      >
        <Icon name="edit" size={20} color={colors.onPrimary} />
        <Text style={[type.label, styles.actionLabel, { color: colors.onPrimary }]} maxFontSizeMultiplier={1.2}>
          Edit
        </Text>
      </Pressable>
      <Pressable
        onPress={confirm}
        disabled={deleting}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${view.title}`}
        accessibilityState={{ disabled: deleting }}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? "auto" : "no-hide-descendants"}
        style={({ pressed }) => [styles.action, { backgroundColor: colors.warmText }, pressed && pressedStyle.pressed]}
      >
        <Icon name="trash" size={20} color={colors.onPrimary} />
        <Text style={[type.label, styles.actionLabel, { color: colors.onPrimary }]} maxFontSizeMultiplier={1.2}>
          Delete
        </Text>
      </Pressable>
    </View>
  );

  return (
    <Swipeable
      ref={swipe}
      enabled={!deleting}
      renderRightActions={renderRightActions}
      overshootRight={false}
      onSwipeableWillOpen={() => setOpen(true)}
      onSwipeableClose={() => setOpen(false)}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={view.accessibilityLabel}
        accessibilityHint="Actions available: edit, delete"
        accessibilityState={{ busy: deleting }}
        accessibilityActions={[
          { name: "edit", label: "Edit" },
          { name: "delete", label: "Delete" },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "edit") startEdit();
          else if (e.nativeEvent.actionName === "delete") confirm();
        }}
        style={[
          styles.row,
          { backgroundColor: colors.surface },
          divider && { borderBottomWidth: 1, borderBottomColor: colors.divider },
          deleting && styles.deleting,
        ]}
      >
        <View style={[styles.badge, { backgroundColor: egg ? colors.surfaceMuted : colors.warmMuted }]}>
          <Icon name={egg ? "egg" : "receipt"} size={18} color={egg ? colors.primary : colors.warmText} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {view.title}
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {view.meta}
          </Text>
        </View>
        <Text
          style={[styles.value, { color: egg ? colors.primary : colors.warmText }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
        >
          {view.value}
        </Text>
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  deleting: { opacity: 0.5 },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  meta: { fontFamily: fontFamily.body, fontSize: 12 },
  value: { fontFamily: fontFamily.display, fontSize: 20, fontVariant: ["tabular-nums"], flexShrink: 0 },
  actions: { flexDirection: "row" },
  action: { width: 80, alignItems: "center", justifyContent: "center", gap: 2 },
  actionLabel: { fontSize: 12 },
});
