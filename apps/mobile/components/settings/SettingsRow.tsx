import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";
import { Icon } from "../ui";
import { pressedStyle } from "../ui/pressed";

type SettingsRowProps = {
  title: string;
  /** Second line under the title ("Opens on the Today screen"). */
  subtitle?: string;
  /** Text on the right ("System"); `trailing` replaces it (a spinner while it loads). */
  value?: string;
  valueTone?: "accent" | "muted";
  trailing?: ReactNode;
  /** Pressable rows get a chevron. */
  onPress?: () => void;
  /** A pressable row that can't be pressed right now (dimmed). */
  disabled?: boolean;
  divider?: boolean;
  accessibilityLabel?: string;
};

/** A Settings card row: title (and subtitle) on the left, value and chevron on the right. */
export function SettingsRow({
  title,
  subtitle,
  value,
  valueTone = "accent",
  trailing,
  onPress,
  disabled = false,
  divider = false,
  accessibilityLabel,
}: SettingsRowProps) {
  const { colors } = useTheme();
  const label = accessibilityLabel ?? (value ? `${title}, ${value}` : title);
  const rowStyle = [
    styles.row,
    { minHeight: subtitle ? 56 : 48 },
    divider && { borderBottomWidth: 1, borderBottomColor: colors.divider },
  ];
  const content = (
    <>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]} maxFontSizeMultiplier={1.6}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textMuted }]} maxFontSizeMultiplier={1.6}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.right}>
        {trailing ??
          (value ? (
            <Text
              style={[styles.value, { color: valueTone === "muted" ? colors.textMuted : colors.textAccent }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {value}
            </Text>
          ) : null)}
        {onPress ? <Icon name="chevronRight" size={16} color={colors.sage} strokeWidth={2.5} /> : null}
      </View>
    </>
  );

  if (!onPress) {
    return (
      <View style={rowStyle} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={subtitle}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [rowStyle, pressed && pressedStyle.pressed, disabled && styles.disabled]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  text: { flex: 1 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  subtitle: { fontFamily: fontFamily.body, fontSize: 12 },
  right: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, maxWidth: "50%" },
  disabled: { opacity: 0.5 },
  value: { fontFamily: fontFamily.body, fontSize: 14, fontVariant: ["tabular-nums"], flexShrink: 1 },
});
