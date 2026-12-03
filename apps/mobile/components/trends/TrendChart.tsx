import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { formatPerDay, formatTarget } from "../../lib/money";
import { bestDayLabel, type TrendBar, type TrendsSummary } from "../../lib/trends";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

type TrendChartProps = {
  summary: TrendsSummary;
  bars: TrendBar[];
  targetRatio: number | null;
  target: number | null;
  fromLabel: string;
  toLabel: string;
  a11y: { label: string; value: string };
};

const BAR_AREA = 110;
/** Enough dashes for the widest column (640 pt); the row clips the rest. */
const DASHES = Array.from({ length: 80 }, (_, i) => i);

export function TrendChart({ summary, bars, targetRatio, target, fromLabel, toLabel, a11y }: TrendChartProps) {
  const { colors, hero, type } = useTheme();
  const gap = bars.length > 40 ? 2 : 3;
  const showTarget = target !== null && target > 0;
  const lineRatio = targetRatio !== null && Number.isFinite(targetRatio) ? Math.min(1, Math.max(0, targetRatio)) : null;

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
      <View
        style={[styles.bars, { gap }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={a11y.label}
        accessibilityValue={{ text: a11y.value }}
      >
        {/* Drawn first so the bars paint over it, as in the mockup. */}
        {lineRatio !== null ? (
          <View pointerEvents="none" style={[styles.targetLine, { bottom: lineRatio * BAR_AREA - 1 }]}>
            {DASHES.map((i) => (
              <View key={i} style={[styles.dash, { backgroundColor: hero.warm }]} />
            ))}
          </View>
        ) : null}
        {bars.map((b) => {
          const ratio = Number.isFinite(b.heightRatio) ? Math.max(0, b.heightRatio) : 0;
          const height = b.value > 0 ? Math.max(2, ratio * BAR_AREA) : 0;
          return (
            <View
              key={b.start}
              style={[styles.bar, { height, backgroundColor: b.best ? colors.chartHighlight : colors.sage }]}
            />
          );
        })}
      </View>
      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {fromLabel}
        </Text>
        <Text style={[styles.footerText, styles.footerMid, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {bestDayLabel(summary)}
        </Text>
        <Text style={[styles.footerText, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {toLabel}
        </Text>
      </View>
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
  bars: { height: BAR_AREA, flexDirection: "row", alignItems: "flex-end" },
  bar: { flex: 1, borderRadius: 3 },
  targetLine: { position: "absolute", left: 0, right: 0, height: 2, flexDirection: "row", gap: 4, overflow: "hidden" },
  dash: { width: 6, height: 2 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  footerText: { fontFamily: fontFamily.body, fontSize: 12, fontVariant: ["tabular-nums"] },
  footerMid: { flexShrink: 1, textAlign: "center" },
});
