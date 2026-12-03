import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { weekSummary, type HistoryEntry, type WeekGroup } from "../../lib/history";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

type WeekSectionProps = {
  group: WeekGroup;
  renderRow(e: HistoryEntry, last: boolean): ReactNode;
};

/** One Monday-start week: its title, its total once the week is complete, and its rows in a card. */
export function WeekSection({ group, renderRow }: WeekSectionProps) {
  const { colors, type } = useTheme();
  const summary = weekSummary(group);
  const count = group.entries.length;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text
          style={[type.section, styles.title, { color: colors.primary }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={1.4}
        >
          {group.title}
        </Text>
        {summary ? (
          <Text style={[styles.summary, { color: colors.textAccent }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {summary}
          </Text>
        ) : null}
      </View>
      <Card padded={false} style={styles.card}>
        {group.entries.map((e, i) => renderRow(e, i === count - 1))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  header: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 4,
  },
  title: { flexShrink: 1 },
  summary: { fontFamily: fontFamily.body, fontSize: 13, fontVariant: ["tabular-nums"], flexShrink: 0 },
  card: { paddingHorizontal: 14, borderRadius: 20, overflow: "hidden" },
});
