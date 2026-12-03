import { formatDateOnly, type DateOnly } from "@flocknerd/shared";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";
import { Icon, IconButton } from "../ui";
import { pressedStyle } from "../ui/pressed";

type TodayHeaderProps = {
  /** The screen's `useToday()` value, so the header and the hero always agree on the day. */
  today: DateOnly;
  onFlockPress(): void;
  onBellPress(): void;
  onAvatarPress(): void;
  /** Null while the flock is loading, failed or missing: the title reads "Today" and isn't a button. */
  flockName: string | null;
  unreadCount: number;
  initial: string | null;
};

export function TodayHeader({
  today,
  onFlockPress,
  onBellPress,
  onAvatarPress,
  flockName,
  unreadCount,
  initial,
}: TodayHeaderProps) {
  const { colors, hero, type } = useTheme();

  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        <Text
          style={[type.label, styles.date, { color: colors.textAccent }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {formatDateOnly(today, "EEEE, MMMM d")}
        </Text>
        {flockName === null ? (
          <Text
            accessibilityRole="header"
            style={[type.screenTitle, styles.plainTitle, { color: colors.primary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
          >
            Today
          </Text>
        ) : (
          <Pressable
            onPress={onFlockPress}
            accessibilityRole="button"
            accessibilityLabel={flockName}
            accessibilityHint="Switch or open flock"
            style={({ pressed }) => [styles.flockButton, pressed && pressedStyle.pressed]}
          >
            <Text
              style={[type.screenTitle, styles.flockName, { color: colors.primary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {flockName}
            </Text>
            <Icon name="chevronDown" size={18} color={colors.primary} strokeWidth={2.5} />
          </Pressable>
        )}
      </View>
      <View style={styles.actions}>
        <IconButton
          icon="bell"
          onPress={onBellPress}
          badge={unreadCount > 0}
          accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        />
        <Pressable
          onPress={onAvatarPress}
          accessibilityRole="button"
          accessibilityLabel="Settings and account"
          style={({ pressed }) => [styles.avatar, { backgroundColor: hero.bg }, pressed && pressedStyle.pressed]}
        >
          {initial ? (
            <Text style={[type.stat, styles.initial, { color: hero.text }]} maxFontSizeMultiplier={1}>
              {initial}
            </Text>
          ) : (
            <Icon name="user" size={20} color={hero.text} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  titles: { flex: 1, gap: 2 },
  date: { fontFamily: fontFamily.bodyMedium },
  flockButton: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, alignSelf: "flex-start" },
  flockName: { flexShrink: 1 },
  plainTitle: { minHeight: 44, textAlignVertical: "center", lineHeight: 44 },
  actions: { flexDirection: "row", gap: 8 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 18 },
});
