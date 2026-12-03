import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type RowProps = {
  title: string;
  meta?: string;
  metaTone?: "accent" | "warm" | "muted";
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  divider?: boolean;
  done?: boolean;
  /** Row toggles `done` (a chore): exposed as a checkbox with checked state instead of a button. */
  toggle?: boolean;
  /** Marks a non-toggle pressable row as the selected (or, when false, unselected) option of a picker. Leave undefined for plain buttons. */
  selected?: boolean;
  /** Pressable row that cannot be pressed right now. */
  disabled?: boolean;
  /** Row whose action is in flight: exposed as busy and kept at full opacity even while disabled. */
  busy?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /**
   * `leading` is its own control (a chore checkbox). It sits beside the pressable area instead of inside it,
   * so screen readers reach both and a tap on it never also presses the row.
   */
  leadingInteractive?: boolean;
};

export function Row({
  title,
  meta,
  metaTone = "accent",
  leading,
  trailing,
  onPress,
  divider = true,
  done = false,
  toggle = false,
  selected,
  disabled = false,
  busy = false,
  accessibilityLabel,
  accessibilityHint,
  leadingInteractive = false,
}: RowProps) {
  const { colors, type } = useTheme();
  const { fontScale } = useWindowDimensions();
  // At the accessibility text sizes the meta moves under the title, so the title keeps the row's width.
  const stacked = !!meta && fontScale >= 1.6;

  const metaColor = done
    ? colors.textMuted
    : metaTone === "warm"
      ? colors.warmText
      : metaTone === "muted"
        ? colors.textMuted
        : colors.textAccent;

  const separateLeading = leadingInteractive && !!onPress;

  const titleText = (
    <Text
      style={[type.rowTitle, styles.title, { color: done ? colors.textMuted : colors.text }, done && styles.done]}
      numberOfLines={stacked ? 3 : 2}
    >
      {title}
    </Text>
  );
  const metaText = meta ? (
    <Text
      style={[type.label, { fontFamily: fontFamily.body, color: metaColor }]}
      numberOfLines={1}
      // Capped like chips and segments so the title keeps room at the largest text sizes.
      maxFontSizeMultiplier={1.4}
    >
      {meta}
    </Text>
  ) : null;

  const content = (
    <>
      {separateLeading ? null : leading}
      {stacked ? (
        <View style={styles.stack}>
          {titleText}
          {metaText}
        </View>
      ) : (
        <>
          {titleText}
          {metaText}
        </>
      )}
      {trailing}
    </>
  );

  const rowStyle = [styles.row, divider && { borderBottomWidth: 1, borderBottomColor: colors.divider }];

  if (onPress) {
    const pressable = (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole={toggle ? "checkbox" : "button"}
        accessibilityState={toggle ? { checked: done, disabled } : { disabled, busy, ...(selected === undefined ? {} : { selected }) }}
        accessibilityLabel={accessibilityLabel ?? (meta ? `${title}, ${meta}` : title)}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [
          separateLeading ? styles.inner : rowStyle,
          pressed && pressedStyle.pressed,
          disabled && !busy && styles.disabled,
        ]}
      >
        {content}
      </Pressable>
    );
    if (!separateLeading) return pressable;
    return (
      <View style={rowStyle}>
        {leading}
        {pressable}
      </View>
    );
  }

  return (
    <View style={rowStyle} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12 },
  inner: { flex: 1, alignSelf: "stretch", minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flexGrow: 1, flexShrink: 1 },
  stack: { flex: 1, paddingVertical: 8, gap: 2 },
  disabled: { opacity: 0.5 },
  done: { textDecorationLine: "line-through" },
});
