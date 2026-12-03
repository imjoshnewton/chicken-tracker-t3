import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";

type RowProps = {
  title: string;
  meta?: string;
  metaTone?: "accent" | "warm" | "muted";
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  divider?: boolean;
  done?: boolean;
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
          { fontFamily: fontFamily.bodyMedium, color: done ? colors.textMuted : colors.text },
          done && styles.done,
        ]}
        numberOfLines={2}
      >
        {title}
      </Text>
      {meta ? (
        <Text style={[type.label, { fontFamily: fontFamily.body, color: metaColor }]} numberOfLines={1}>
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
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? (meta ? `${title}, ${meta}` : title)}
        style={rowStyle}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={rowStyle} accessibilityLabel={accessibilityLabel}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flexGrow: 1, flexShrink: 1 },
  done: { textDecorationLine: "line-through" },
});
