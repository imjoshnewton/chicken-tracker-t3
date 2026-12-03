import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  tone?: "action" | "primary";
  disabled?: boolean;
  loading?: boolean;
};

export function PrimaryButton({ label, onPress, tone = "action", disabled, loading }: PrimaryButtonProps) {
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
        { backgroundColor: background },
        disabled && styles.disabled,
        pressed && !inactive && pressedStyle.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Text
          style={[type.label, styles.label, { color: foreground }]}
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
  label: { fontSize: 16 },
  disabled: { opacity: 0.5 },
});
