import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type SegmentedControlProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  size?: "compact" | "full";
  accessibilityLabel: string;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "compact",
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const { colors, hero, type } = useTheme();
  const compact = size === "compact";

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, padding: 3 },
        compact ? { alignSelf: "flex-start" } : { borderRadius: 24 },
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            hitSlop={compact ? { top: 3, bottom: 3 } : undefined}
            style={({ pressed }) => [
              styles.segment,
              compact ? styles.compact : styles.full,
              selected && { backgroundColor: hero.bg },
              pressed && pressedStyle.pressed,
            ]}
          >
            <Text
              style={[
                type.label,
                { fontSize: compact ? 13 : 14, color: selected ? hero.text : colors.textAccent },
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
  full: { flex: 1, height: 44, borderRadius: 22 },
});
