import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { FlockBreedTableRow } from "../../lib/wide";
import { useTheme } from "../../providers/ThemeProvider";
import { Card, Icon, PillButton } from "../ui";
import { pressedStyle } from "../ui/pressed";
import { BreedAvatar } from "./BreedList";
import { useFlockTableLayout } from "./useFlockTableLayout";

type BreedsTableProps = { rows: FlockBreedTableRow[]; onAdd(): void; onEdit(row: FlockBreedTableRow): void };

/** Column widths; the numbers take at least these and grow rather than truncate (the name gives way). */
const COL = { hens: 64, perDay: 88, layRate: 72, chevron: 16 } as const;

/** The wide Flock page's Breeds card: one pressable row per breed with hens, eggs a day and lay rate. */
export function BreedsTable({ rows, onAdd, onEdit }: BreedsTableProps) {
  const { colors, type } = useTheme();
  const { layout, onLayout } = useFlockTableLayout();
  const stacked = layout === "stacked";
  const headerText = [styles.headerText, { color: colors.textAccent }];

  return (
    <Card padded={false} style={styles.card}>
      <View onLayout={onLayout} style={styles.inner}>
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            style={[type.section, styles.title, { color: colors.primary }]}
            maxFontSizeMultiplier={1.4}
          >
            Breeds
          </Text>
          <PillButton label="Add breed" size="sm" tone="muted" onPress={onAdd} />
        </View>

        {rows.length === 0 ? (
          <Text style={[type.body, styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            No breeds yet
          </Text>
        ) : (
          <View>
            {stacked ? null : (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={styles.header}
              >
                <Text style={[headerText, styles.name]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  Breed
                </Text>
                <Text style={[headerText, styles.hens]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  Hens
                </Text>
                <Text style={[headerText, styles.perDay]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  Eggs a day
                </Text>
                <Text style={[headerText, styles.layRate]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  Lay rate
                </Text>
                <View style={styles.chevron} />
              </View>
            )}
            {rows.map((row) => {
              const hens = (
                <Text style={[styles.number, !stacked && styles.hens, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
                  {stacked ? `${row.hens} hens` : row.hens}
                </Text>
              );
              const perDay = (
                <Text style={[styles.perDayValue, !stacked && styles.perDay, { color: colors.primary }]} maxFontSizeMultiplier={1.3}>
                  {stacked ? `${row.perDay} eggs a day` : row.perDay}
                </Text>
              );
              const layRate = (
                <Text
                  style={[styles.number, !stacked && styles.layRate, { color: colors.textAccent }]}
                  maxFontSizeMultiplier={1.4}
                >
                  {stacked ? `${row.layRate} lay rate` : row.layRate}
                </Text>
              );
              return (
                <Pressable
                  key={row.id}
                  onPress={() => onEdit(row)}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.label}, ${row.hens} hens, ${row.perDay} eggs a day, lay rate ${row.layRate}`}
                  accessibilityHint="Edit breed"
                  style={({ pressed }) => [
                    styles.row,
                    { borderTopColor: colors.divider },
                    pressed && pressedStyle.pressed,
                  ]}
                >
                  <BreedAvatar row={row} />
                  {stacked ? (
                    <View style={styles.name}>
                      <Text
                        style={[styles.label, { color: colors.text }]}
                        numberOfLines={2}
                        maxFontSizeMultiplier={1.4}
                      >
                        {row.label}
                      </Text>
                      <View style={styles.stackedNumbers}>
                        {hens}
                        {perDay}
                        {layRate}
                      </View>
                    </View>
                  ) : (
                    <>
                      <Text
                        style={[styles.label, styles.name, { color: colors.text }]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.4}
                      >
                        {row.label}
                      </Text>
                      {hens}
                      {perDay}
                      {layRate}
                    </>
                  )}
                  <View style={styles.chevron}>
                    <Icon name="chevronRight" size={16} strokeWidth={2.5} color={colors.sage} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24 },
  inner: { padding: 20, gap: 8 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flexShrink: 1 },
  empty: { paddingVertical: 12 },
  header: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 12 },
  headerText: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  row: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  name: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  // Counts and rates never truncate: at least their column's width, wider when the value needs it.
  hens: { minWidth: COL.hens, flexShrink: 0, textAlign: "right" },
  perDay: { minWidth: COL.perDay, flexShrink: 0, textAlign: "right" },
  layRate: { minWidth: COL.layRate, flexShrink: 0, textAlign: "right" },
  number: { fontFamily: fontFamily.body, fontSize: 15, fontVariant: ["tabular-nums"] },
  perDayValue: { fontFamily: fontFamily.display, fontSize: 18, fontVariant: ["tabular-nums"] },
  // Stacked: the three values wrap in a line under the name, left-aligned at their natural width.
  stackedNumbers: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 12, rowGap: 2 },
  chevron: { width: COL.chevron, alignItems: "flex-end" },
});
