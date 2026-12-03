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

// The action's text sits in the row as an invisible copy, so the row keeps the plain header's height and baseline.
// The button is laid over it: a 44 pt frame starting 14 pt above the text (centred on a 13 pt line, 8 pt wider each
// side) with the visible text exactly where the copy is, drawn above the next sibling (zIndex) so the card below
// can't take the overlap. Padding with negative margins instead made the row 12 pt taller
// under baseline alignment and gave a 42 pt frame.
const ACTION_HEIGHT = 44;
const ACTION_PAD_TOP = 14;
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
        <View style={styles.actionSlot}>
          <Text
            style={[type.label, styles.underline, styles.placeholder]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {action.label}
          </Text>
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
        </View>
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
  actionSlot: { flexShrink: 0 },
  placeholder: { opacity: 0 },
  action: {
    position: "absolute",
    top: -ACTION_PAD_TOP,
    height: ACTION_HEIGHT,
    paddingTop: ACTION_PAD_TOP,
    left: -ACTION_PAD_X,
    right: -ACTION_PAD_X,
    minWidth: 44,
    alignItems: "center",
  },
  note: { flexShrink: 0, fontFamily: fontFamily.body },
  underline: { textDecorationLine: "underline" },
});
