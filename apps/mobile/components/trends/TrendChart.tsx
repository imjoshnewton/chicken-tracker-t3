import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { formatPerDay, formatTarget } from "../../lib/money";
import { bestDayLabel, type TrendBar, type TrendsSummary } from "../../lib/trends";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";
import { TrendBars } from "./TrendBars";

type TrendChartProps = {
  summary: TrendsSummary;
  bars: TrendBar[];
  targetRatio: number | null;
  target: number | null;
  fromLabel: string;
  toLabel: string;
  a11y: { label: string; value: string };
  /** Passed to TrendBars (default 110; wide Trends 220). */
  barHeight?: number;
};

export function TrendChart({ summary, bars, targetRatio, target, fromLabel, toLabel, a11y, barHeight }: TrendChartProps) {
  const { colors, type } = useTheme();
  const showTarget = target !== null && target > 0;

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.top}>
        <View style={styles.totalRow}>
          <Text
            style={[type.bigNumber, styles.number, { color: colors.primary }]}
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
          >
            {summary.total}
          </Text>
          <Text style={[styles.avg, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
            {`eggs · ${formatPerDay(summary.avgPerDay)} a day`}
          </Text>
        </View>
        {showTarget ? (
          <Text style={[styles.target, { color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
            {`Target ${formatTarget(target)}`}
          </Text>
        ) : null}
      </View>
      <TrendBars
        bars={bars}
        targetRatio={targetRatio}
        fromLabel={fromLabel}
        toLabel={toLabel}
        middleLabel={bestDayLabel(summary)}
        barHeight={barHeight}
        a11y={a11y}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 18, gap: 12 },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", columnGap: 8 },
  totalRow: { flexDirection: "row", alignItems: "baseline", gap: 8, flexShrink: 1 },
  number: { fontVariant: ["tabular-nums"] },
  avg: { fontFamily: fontFamily.body, fontSize: 14, fontVariant: ["tabular-nums"], flexShrink: 1 },
  target: { fontFamily: fontFamily.bodySemi, fontSize: 13, fontVariant: ["tabular-nums"] },
});
