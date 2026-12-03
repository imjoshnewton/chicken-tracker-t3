import { Pressable, StyleSheet } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { Icon } from "./Icon";
import { pressedStyle } from "./pressed";

type ChoreCheckboxProps = {
  checked: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

export function ChoreCheckbox({
  checked,
  onPress,
  accessibilityLabel,
  disabled = false,
}: ChoreCheckboxProps) {
  const { colors, hero, scheme } = useTheme();
  const checkColor = scheme === "dark" ? hero.text : colors.onPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={9}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      style={({ pressed }) => [
        styles.box,
        checked
          ? { backgroundColor: colors.success, borderColor: colors.success }
          : { backgroundColor: colors.surface, borderColor: colors.sage },
        // A done chore keeps its solid check (Today.html); only an open box fades when it can't be pressed.
        disabled && !checked && styles.disabled,
        pressed && pressedStyle.pressed,
      ]}
    >
      {checked ? (
        <Icon name="check" size={14} color={checkColor} strokeWidth={3.5} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.4 },
});
