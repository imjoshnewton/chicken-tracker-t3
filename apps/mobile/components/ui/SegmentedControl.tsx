import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type SegmentedControlProps<T extends string> = {
  options: { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (v: T) => void;
  size?: "compact" | "full" | "fit";
  accessibilityLabel: string;
  /** Every segment ignores presses and reads as disabled. */
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "compact",
  accessibilityLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  const { colors, hero, type } = useTheme();
  const compact = size === "compact";
  const fit = size === "fit";
  const small = compact || fit;

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, padding: 3 },
        small ? { alignSelf: "flex-start" } : { borderRadius: 24 },
      ]}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (!disabled) onChange(option.value);
            }}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={disabled ? { selected, disabled: true } : { selected }}
            hitSlop={small ? { top: 3, bottom: 3 } : undefined}
            style={({ pressed }) => [
              styles.segment,
              compact ? styles.compact : fit ? [styles.fit, index === 0 && styles.fitFirst] : styles.full,
              selected && { backgroundColor: hero.bg },
              disabled && styles.disabled,
              pressed && !disabled && pressedStyle.pressed,
            ]}
          >
            <Text
              style={[
                type.label,
                { fontSize: small ? 13 : 14, color: selected ? hero.text : colors.textAccent },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: 22 },
  segment: { alignItems: "center", justifyContent: "center" },
  compact: { width: 44, height: 38, borderRadius: 19 },
  fit: { minWidth: 44, height: 38, borderRadius: 19, paddingHorizontal: 12 },
  fitFirst: { paddingHorizontal: 14 },
  full: { flex: 1, height: 44, borderRadius: 22 },
  disabled: { opacity: 0.5 },
});
