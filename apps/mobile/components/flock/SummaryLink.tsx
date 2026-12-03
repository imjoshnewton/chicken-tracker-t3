import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { summaryLinkView } from "../../lib/flock";
import { useTheme } from "../../providers/ThemeProvider";
import { Card, Icon } from "../ui";
import { pressedStyle } from "../ui/pressed";

type SummaryLinkProps = { view: ReturnType<typeof summaryLinkView>; onPress(): void };

export function SummaryLink({ view, onPress }: SummaryLinkProps) {
  const { colors, type } = useTheme();
  return (
    <Card padded={false} style={styles.card}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={view.accessibilityLabel}
        style={({ pressed }) => [styles.row, pressed && pressedStyle.pressed]}
      >
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
            {view.title}
          </Text>
          {view.meta !== null ? (
            <Text
              style={[type.meta, styles.meta, { color: colors.textMuted }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {view.meta}
            </Text>
          ) : null}
        </View>
        <Icon name="chevronRight" size={16} strokeWidth={2.5} color={colors.sage} />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 14 },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  text: { flex: 1 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  meta: { fontVariant: ["tabular-nums"] },
});
