import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type SectionHeaderProps = {
  title: string;
  /** Short note on the right ("$71 total"). Ignored when `action` is given. */
  note?: string | null;
  action?: { label: string; onPress: () => void; accessibilityLabel?: string };
};

// A 13 pt line is about 18 pt high: 13 pt of slop above and below takes the target to 44.
const ACTION_SLOP = { top: 13, bottom: 13, left: 10, right: 10 };

export function SectionHeader({ title, note, action }: SectionHeaderProps) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.row}>
      <Text
        accessibilityRole="header"
        style={[type.section, styles.title, { color: colors.primary }]}
        maxFontSizeMultiplier={1.4}
      >
        {title}
      </Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel ?? action.label}
          hitSlop={ACTION_SLOP}
          style={({ pressed }) => [styles.action, pressed && pressedStyle.pressed]}
        >
          <Text
            style={[type.label, styles.underline, { color: colors.primary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
          >
            {action.label}
          </Text>
        </Pressable>
      ) : note ? (
        <Text
          style={[type.label, styles.note, { color: colors.textAccent }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 4,
  },
  title: { flexShrink: 1 },
  action: { flexShrink: 0 },
  note: { flexShrink: 0, fontFamily: fontFamily.body },
  underline: { textDecorationLine: "underline" },
});
