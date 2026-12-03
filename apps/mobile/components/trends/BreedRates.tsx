import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { formatPerDay } from "../../lib/money";
import { breedRateA11yLabel, type BreedRateRow } from "../../lib/trends";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

export function BreedRates({ rows }: { rows: BreedRateRow[] }) {
  const { colors, hero } = useTheme();
  const toneColor: Record<BreedRateRow["tone"], string> = {
    warm: hero.warm,
    primary: colors.primary,
    alt: colors.chartAlt,
    unattributed: colors.textMuted,
  };

  return (
    <Card padded={false} style={styles.card}>
      <Text style={[styles.title, { color: colors.primary }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
        By breed, eggs a day
      </Text>
      {rows.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          Add breeds to see eggs by breed
        </Text>
      ) : (
        rows.map((row) => {
          const ratio = Number.isFinite(row.ratio) ? Math.min(1, Math.max(0, row.ratio)) : 0;
          return (
            <View key={row.key} style={styles.row} accessible accessibilityLabel={breedRateA11yLabel(row)}>
              <View style={styles.line}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  {row.label}
                </Text>
                <Text style={[styles.value, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
                  {formatPerDay(row.perDay)}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.track }]}>
                <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: toneColor[row.tone] }]} />
              </View>
            </View>
          );
        })
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 14 },
  empty: { fontFamily: fontFamily.body, fontSize: 14 },
  row: { gap: 4 },
  line: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  name: { fontFamily: fontFamily.body, fontSize: 14, flexShrink: 1 },
  value: { fontFamily: fontFamily.bodySemi, fontSize: 14, fontVariant: ["tabular-nums"] },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
});
