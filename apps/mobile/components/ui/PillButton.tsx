import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type PillButtonProps = {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  /** `surface`: white with a border ("Edit"). `muted`: tinted fill ("View"). */
  tone?: "surface" | "muted";
  /** `md` is 44 pt high; `sm` draws 36 pt inside a 44 pt touch area. */
  size?: "md" | "sm";
  disabled?: boolean;
  /** A spinner replaces the label inside the same pill; presses are ignored while it shows. */
  loading?: boolean;
};

const HEIGHT = { md: 44, sm: 36 } as const;

export function PillButton({
  label,
  onPress,
  accessibilityLabel,
  tone = "surface",
  size = "md",
  disabled = false,
  loading = false,
}: PillButtonProps) {
  const { colors, type } = useTheme();
  const height = HEIGHT[size];
  const pill = (
    <View
      style={[
        styles.pill,
        {
          height,
          borderRadius: height / 2,
          paddingHorizontal: size === "md" ? 16 : 14,
          backgroundColor: tone === "muted" ? colors.surfaceMuted : colors.surface,
        },
        tone === "surface" && { borderWidth: 1, borderColor: colors.border },
      ]}
    >
      <Text
        style={[
          type.label,
          { fontSize: size === "md" ? 14 : 13, color: colors.primary },
          // Kept in the layout (hidden) so the pill keeps the label's width while the spinner shows.
          loading && styles.hidden,
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
      >
        {label}
      </Text>
      {loading ? (
        <View style={styles.spinner} pointerEvents="none">
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={loading ? { disabled: true, busy: true } : { disabled }}
      // The small pill draws 36 pt inside a 44 pt frame, so the target and the Accessibility Inspector both read 44
      // (a 36 pt frame with 4 pt of hitSlop would read 36 in the inspector).
      style={({ pressed }) => [
        styles.target,
        disabled && styles.disabled,
        pressed && !disabled && !loading && pressedStyle.pressed,
      ]}
    >
      {pill}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: 44, minWidth: 44, justifyContent: "center" },
  pill: { alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
});
