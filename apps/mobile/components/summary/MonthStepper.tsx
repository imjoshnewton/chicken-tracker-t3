import type { MonthString } from "@flocknerd/shared";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { monthStepper } from "../../lib/summary";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "../ui/pressed";

type MonthStepperProps = {
  stepper: ReturnType<typeof monthStepper>;
  onChange(month: MonthString): void;
};

/** Previous month on the left; next month on the right unless this is the month in progress. */
export function MonthStepper({ stepper, onChange }: MonthStepperProps) {
  const { colors } = useTheme();
  const { prev, next } = stepper;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onChange(prev.month)}
        accessibilityRole="button"
        accessibilityLabel={prev.accessibilityLabel}
        style={({ pressed }) => [styles.button, styles.left, pressed && pressedStyle.pressed]}
      >
        <Text style={[styles.label, { color: colors.textAccent }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {`‹ ${prev.label}`}
        </Text>
      </Pressable>
      {next ? (
        <Pressable
          onPress={() => onChange(next.month)}
          accessibilityRole="button"
          accessibilityLabel={next.accessibilityLabel}
          style={({ pressed }) => [styles.button, styles.right, pressed && pressedStyle.pressed]}
        >
          <Text style={[styles.label, { color: colors.textAccent }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {`${next.label} ›`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  button: { minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: 4 },
  left: { alignItems: "flex-start" },
  right: { alignItems: "flex-end", marginLeft: "auto" },
  label: { fontFamily: fontFamily.bodySemi, fontSize: 14 },
});
