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

// A 13 pt line is about 18 pt high. The action gets a real 44 pt frame from 13 pt of padding above and below, and an
// equal negative margin keeps the header's height. The row sits above the next sibling (zIndex) so the card below
// can't take the overlap.
const ACTION_PAD_Y = 13;
const ACTION_PAD_X = 8;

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
    zIndex: 1,
  },
  title: { flexShrink: 1 },
  action: {
    flexShrink: 0,
    minWidth: 44,
    alignItems: "center",
    paddingVertical: ACTION_PAD_Y,
    marginVertical: -ACTION_PAD_Y,
    paddingHorizontal: ACTION_PAD_X,
    marginHorizontal: -ACTION_PAD_X,
  },
  note: { flexShrink: 0, fontFamily: fontFamily.body },
  underline: { textDecorationLine: "underline" },
});
