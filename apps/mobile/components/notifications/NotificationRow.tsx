import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { NotificationRowView } from "../../lib/notifications";
import { useTheme } from "../../providers/ThemeProvider";
import { PillButton } from "../ui";
import { pressedStyle } from "../ui/pressed";

type NotificationRowProps = {
  view: NotificationRowView;
  /** Draws the divider under the row (every row but the card's last). */
  divider: boolean;
  /** A mark-read request for this row is in flight. */
  marking: boolean;
  onView(): void;
  onMarkRead(): void;
};

/**
 * One notification: unread dot, title, meta, and a View pill when the link names an app route. An unread row with
 * no route is itself the button that marks it read.
 */
export function NotificationRow({ view, divider, marking, onView, onMarkRead }: NotificationRowProps) {
  const { colors, hero, type } = useTheme();

  const content = (
    <>
      <View
        style={[styles.dot, { backgroundColor: view.unread ? hero.warm : "transparent" }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {view.title}
        </Text>
        <Text style={[type.meta, { color: colors.textMuted }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {view.meta}
        </Text>
      </View>
    </>
  );

  const rowStyle = [styles.row, divider && { borderBottomWidth: 1, borderBottomColor: colors.divider }];

  if (view.target === null && view.unread) {
    return (
      <Pressable
        onPress={onMarkRead}
        disabled={marking}
        accessibilityRole="button"
        accessibilityLabel={view.accessibilityLabel}
        accessibilityHint="Mark as read"
        accessibilityState={{ disabled: marking, busy: marking }}
        style={({ pressed }) => [rowStyle, pressed && !marking && pressedStyle.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={rowStyle}>
      {/* The dot and text read as one element carrying the row's label; the pill stays its own button. */}
      <View style={styles.main} accessible accessibilityLabel={view.accessibilityLabel}>
        {content}
      </View>
      {view.target !== null ? (
        <PillButton
          label={view.actionLabel}
          accessibilityLabel={`${view.actionLabel}: ${view.title}`}
          tone="muted"
          size="sm"
          onPress={onView}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  text: { flex: 1 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
});
