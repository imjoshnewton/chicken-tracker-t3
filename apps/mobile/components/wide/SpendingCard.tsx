import { StyleSheet, Text, View } from "react-native";

import type { SpendingRow } from "../../lib/wide";
import { useTheme } from "../../providers/ThemeProvider";
import { BarRow, Card, SectionHeader } from "../ui";

/** Spending by category as bar rows in a card, with the range's total as the header note. */
export function SpendingCard({ rows, total }: { rows: SpendingRow[]; total: string | null }) {
  const { colors } = useTheme();
  const toneColor = { warm: colors.warm, primary: colors.primary, alt: colors.chartAlt };
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Spending" note={total} />
      <Card padded={false} style={styles.card}>
        {rows.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            No expenses in this range
          </Text>
        ) : (
          rows.map((r, i) => (
            <BarRow
              key={r.key}
              label={r.label}
              value={r.value}
              ratio={r.ratio}
              color={toneColor[r.tone]}
              divider={i < rows.length - 1}
              accessibilityLabel={`${r.label}, ${r.value}, ${Math.round(r.ratio * 100)} percent of spending`}
            />
          ))
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  card: { borderRadius: 24, paddingHorizontal: 20, paddingVertical: 10 },
  empty: { fontSize: 15, paddingVertical: 10 },
});
