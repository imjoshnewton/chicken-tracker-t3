import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";

type WideHeaderProps = {
  title: string;
  subtitle?: string | null;
  /** Makes the title a button (the Flock page's flock switcher). */
  onTitlePress?: () => void;
  titleLabel?: string;
  actions?: ReactNode;
};

/** The wide page header: subtitle over a one-line H1 on the left, a wrapping row of actions on the right. */
export function WideHeader({ title, subtitle, onTitlePress, titleLabel, actions }: WideHeaderProps) {
  const { colors, type } = useTheme();
  const h1 = (
    <Text
      accessibilityRole={onTitlePress ? undefined : "header"}
      style={[type.wideTitle, { color: colors.primary }]}
      numberOfLines={1}
      maxFontSizeMultiplier={1.4}
    >
      {title}
    </Text>
  );
  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
            {subtitle}
          </Text>
        ) : null}
        {onTitlePress ? (
          <Pressable
            onPress={onTitlePress}
            accessibilityRole="button"
            accessibilityLabel={titleLabel ?? title}
            style={styles.titleButton}
          >
            {h1}
          </Pressable>
        ) : (
          h1
        )}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  titles: { flexShrink: 1, minWidth: 0 },
  titleButton: { minHeight: 44, justifyContent: "center" },
  subtitle: { fontFamily: fontFamily.bodyMedium, fontSize: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
});
