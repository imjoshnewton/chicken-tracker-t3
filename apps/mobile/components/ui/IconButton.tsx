import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { Icon, type IconName } from "./Icon";
import { pressedStyle } from "./pressed";

type IconButtonProps = {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: "surface" | "muted" | "primary" | "warm" | "heroInset";
  size?: number;
  /** Defaults to 45% of `size`. */
  iconSize?: number;
  iconStrokeWidth?: number;
  badge?: boolean;
  disabled?: boolean;
  /** Swaps the icon for a spinner and reads as busy. Still 44 pt, and presses are ignored while it shows. */
  loading?: boolean;
};

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = "surface",
  size = 44,
  iconSize,
  iconStrokeWidth,
  badge = false,
  disabled = false,
  loading = false,
}: IconButtonProps) {
  const { colors, hero } = useTheme();

  const look = {
    surface: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      color: colors.primary,
    },
    muted: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.surfaceMuted,
      borderWidth: 0,
      color: colors.primary,
    },
    primary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
      borderWidth: 0,
      color: colors.onPrimary,
    },
    warm: {
      backgroundColor: hero.warm,
      borderColor: hero.warm,
      borderWidth: 0,
      color: hero.onWarm,
    },
    heroInset: {
      backgroundColor: hero.inset,
      borderColor: hero.inset,
      borderWidth: 0,
      color: hero.text,
    },
  }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: look.backgroundColor,
          borderColor: look.borderColor,
          borderWidth: look.borderWidth,
        },
        disabled && { opacity: 0.4 },
        pressed && !disabled && !loading && pressedStyle.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={look.color} />
      ) : (
        <Icon
          name={icon}
          size={iconSize ?? Math.round(size * 0.45)}
          color={look.color}
          strokeWidth={iconStrokeWidth}
        />
      )}
      {badge ? (
        <View
          style={[
            styles.badge,
            { backgroundColor: hero.warm, borderColor: colors.surface },
          ]}
          accessible={false}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: 9,
    right: 10,
    // 9 pt dot plus a 2 pt ring, as in the mockup (content-box).
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
  },
});
