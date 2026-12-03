import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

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
  accessibilityLabel?: string;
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
  accessibilityLabel,
}: RowProps) {
  const { colors, type } = useTheme();

  const metaColor = done
    ? colors.textMuted
    : metaTone === "warm"
      ? colors.warmText
      : metaTone === "muted"
        ? colors.textMuted
        : colors.textAccent;

  const content = (
    <>
      {leading}
      <Text
        style={[
          type.rowTitle,
          styles.title,
          { color: done ? colors.textMuted : colors.text },
          done && styles.done,
        ]}
        numberOfLines={2}
      >
        {title}
      </Text>
      {meta ? (
        <Text
          style={[type.label, { fontFamily: fontFamily.body, color: metaColor }]}
          numberOfLines={1}
          // Capped like chips and segments so the title keeps room at the largest text sizes.
          maxFontSizeMultiplier={1.4}
        >
          {meta}
        </Text>
      ) : null}
      {trailing}
    </>
  );

  const rowStyle = [styles.row, divider && { borderBottomWidth: 1, borderBottomColor: colors.divider }];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole={toggle ? "checkbox" : "button"}
        accessibilityState={toggle ? { checked: done, disabled } : { disabled, ...(selected === undefined ? {} : { selected }) }}
        accessibilityLabel={accessibilityLabel ?? (meta ? `${title}, ${meta}` : title)}
        style={({ pressed }) => [rowStyle, pressed && pressedStyle.pressed, disabled && styles.disabled]}
      >
        {content}
      </Pressable>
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
  title: { flexGrow: 1, flexShrink: 1 },
  disabled: { opacity: 0.5 },
  done: { textDecorationLine: "line-through" },
});
