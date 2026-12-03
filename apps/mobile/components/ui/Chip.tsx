import { Pressable, StyleSheet, Text } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** `radio` inside a radiogroup: the selection reads as checked. */
  accessibilityRole?: "button" | "radio";
};

export function Chip({ label, selected, onPress, disabled = false, accessibilityRole = "button" }: ChipProps) {
  const { colors, hero, type } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={label}
      accessibilityState={accessibilityRole === "radio" ? { checked: selected, disabled } : { selected, disabled }}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: hero.bg, borderColor: hero.bg }
          : { backgroundColor: colors.surface, borderColor: colors.border },
        disabled && { opacity: 0.5 },
        pressed && !disabled && pressedStyle.pressed,
      ]}
    >
      <Text
        style={[type.label, { fontSize: 14, color: selected ? hero.text : colors.primary }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
