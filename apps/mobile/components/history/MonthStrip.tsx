import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { formatMoney, formatPerDozen } from "../../lib/money";
import { useTheme } from "../../providers/ThemeProvider";

type MonthStripProps = {
  label: string;
  eggs: number | null;
  spent: number | null;
  perDozen: number | null;
  loading: boolean;
  /** The whole strip read as one sentence ("November: 248 eggs, $71 spent, $3.43 per dozen"). */
  accessibilityLabel: string;
};

/** This month's eggs, spend and cost per dozen on the hero fill. */
export function MonthStrip({ label, eggs, spent, perDozen, loading, accessibilityLabel }: MonthStripProps) {
  const { colors, hero } = useTheme();

  const cell = (title: string, value: string | null, valueColor: string, divided: boolean) => (
    <View style={[styles.cell, divided && { borderLeftWidth: 1, borderRightWidth: 1, borderColor: hero.divider }]}>
      <Text
        style={[styles.label, { color: hero.muted }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.4}
      >
        {title}
      </Text>
      {loading || value === null ? (
        <View style={styles.spinner}>
          <ActivityIndicator color={hero.text} />
        </View>
      ) : (
        <Text
          style={[styles.value, { color: valueColor }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={1.2}
        >
          {value}
        </Text>
      )}
    </View>
  );

  return (
    <View
      style={[styles.strip, { backgroundColor: hero.bg }]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={accessibilityLabel}
    >
      {cell(label, eggs === null ? null : `${eggs} ${eggs === 1 ? "egg" : "eggs"}`, hero.text, false)}
      {cell("Spent", spent === null ? null : formatMoney(spent, { whole: true }), hero.text, true)}
      {cell("Per dozen", loading ? null : formatPerDozen(perDozen), colors.action, false)}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", borderRadius: 20, paddingVertical: 12 },
  cell: { flex: 1, minWidth: 0, alignItems: "center", gap: 2, paddingHorizontal: 6 },
  label: { fontFamily: fontFamily.body, fontSize: 12 },
  value: { fontFamily: fontFamily.display, fontSize: 20, fontVariant: ["tabular-nums"] },
  spinner: { minHeight: 26, justifyContent: "center" },
});
