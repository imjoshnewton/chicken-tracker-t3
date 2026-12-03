import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";

type ScreenHeaderProps = {
  title: string;
  subtitle: string | null;
  onSubtitlePress?: () => void;
  subtitleLabel?: string;
  right?: ReactNode;
};

export function ScreenHeader({ title, subtitle, onSubtitlePress, subtitleLabel, right }: ScreenHeaderProps) {
  const { colors, type } = useTheme();
  const subtitleText = subtitle ? (
    <Text
      style={[type.label, styles.subtitle, { color: colors.textAccent, fontFamily: fontFamily.bodyMedium }]}
      numberOfLines={1}
      maxFontSizeMultiplier={1.4}
    >
      {subtitle}
    </Text>
  ) : null;

  return (
    <View style={styles.row}>
      <View style={styles.block}>
        {subtitleText && onSubtitlePress ? (
          <Pressable
            onPress={onSubtitlePress}
            accessibilityRole="button"
            accessibilityLabel={subtitleLabel ?? subtitle ?? undefined}
            style={({ pressed }) => [styles.subtitleButton, pressed && pressedStyle.pressed]}
          >
            {subtitleText}
          </Pressable>
        ) : (
          subtitleText
        )}
        <View style={styles.titleBox}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            style={[type.screenTitle, { color: colors.primary }]}
          >
            {title}
          </Text>
        </View>
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 8 },
  block: { gap: 2, flexShrink: 1, maxWidth: "100%" },
  subtitle: { fontSize: 13 },
  subtitleButton: { minHeight: 44, justifyContent: "center" },
  titleBox: { minHeight: 44, justifyContent: "center" },
  right: { flexShrink: 0 },
});
