import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";

export type TotalsItem = {
  label: string;
  value: string;
  /** The Daily target's value, in the yellow `action`. */
  highlight?: boolean;
};

/** The running totals under onboarding's content: a hero-coloured strip, one accessible element per cell. */
export function TotalsStrip({ items }: { items: TotalsItem[] }) {
  const { hero, colors, type } = useTheme();
  return (
    <View style={[styles.strip, { backgroundColor: hero.bg }]}>
      {items.map((item, i) => (
        <View
          key={item.label}
          style={[styles.cell, i > 0 && { borderLeftWidth: 1, borderLeftColor: hero.divider }]}
          accessible
          accessibilityLabel={`${item.label}, ${item.value}`}
        >
          <Text style={[type.meta, { color: hero.muted }]} maxFontSizeMultiplier={1.4}>
            {item.label}
          </Text>
          <Text
            style={[type.stat, styles.value, { color: item.highlight ? colors.action : hero.text }]}
            maxFontSizeMultiplier={1.3}
          >
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", borderRadius: 20, paddingVertical: 12 },
  cell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 8 },
  value: { fontSize: 24, lineHeight: 30, textAlign: "center" },
});
