import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  tone?: "action" | "primary";
  disabled?: boolean;
  loading?: boolean;
  /** `compact`: a 44 pt header pill (the wide Summary's Share). Defaults to the full 52 pt button. */
  size?: "default" | "compact";
};

export function PrimaryButton({
  label,
  onPress,
  tone = "action",
  disabled,
  loading,
  size = "default",
}: PrimaryButtonProps) {
  const { colors, type } = useTheme();
  const background = tone === "action" ? colors.action : colors.primary;
  const foreground = tone === "action" ? colors.onAction : colors.onPrimary;
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        size === "compact" && styles.compact,
        { backgroundColor: background },
        disabled && styles.disabled,
        pressed && !inactive && pressedStyle.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Text
          style={[type.label, styles.label, size === "compact" && styles.compactLabel, { color: foreground }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.6}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  compact: { height: 44, borderRadius: 22, paddingHorizontal: 22 },
  label: { fontSize: 16 },
  compactLabel: { fontSize: 14 },
  disabled: { opacity: 0.5 },
});
