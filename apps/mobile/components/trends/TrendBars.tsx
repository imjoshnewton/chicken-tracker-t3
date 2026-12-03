import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { TrendBar } from "../../lib/trends";
import { useTheme } from "../../providers/ThemeProvider";

type TrendBarsProps = {
  bars: TrendBar[];
  targetRatio: number | null;
  fromLabel: string;
  toLabel: string;
  /** Shown between the two axis labels (Trends: the best day); the slot is left out when undefined. */
  middleLabel?: string;
  /** Height of the bar area; 110 by default (phones). Wide: Trends 220, Summary 150. */
  barHeight?: number;
  a11y: { label: string; value: string };
};

const BAR_AREA = 110;
/** Enough dashes for the widest chart (the 1080 pt wide column, full width); the row clips the rest. */
const DASHES = Array.from({ length: 110 }, (_, i) => i);

/** The bars, dashed target line and axis row drawn under a trend header. One image for assistive tech. */
export function TrendBars({
  bars,
  targetRatio,
  fromLabel,
  toLabel,
  middleLabel,
  barHeight = BAR_AREA,
  a11y,
}: TrendBarsProps) {
  const { colors, hero } = useTheme();
  const gap = bars.length > 40 ? 2 : 3;
  const lineRatio = targetRatio !== null && Number.isFinite(targetRatio) ? Math.min(1, Math.max(0, targetRatio)) : null;

  return (
    <>
      <View
        style={[styles.bars, { gap, height: barHeight }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={a11y.label}
        accessibilityValue={{ text: a11y.value }}
      >
        {/* Drawn first so the bars paint over it, as in the mockup. */}
        {lineRatio !== null ? (
          <View pointerEvents="none" style={[styles.targetLine, { bottom: lineRatio * barHeight - 1 }]}>
            {DASHES.map((i) => (
              <View key={i} style={[styles.dash, { backgroundColor: hero.warm }]} />
            ))}
          </View>
        ) : null}
        {bars.map((b) => {
          const ratio = Number.isFinite(b.heightRatio) ? Math.max(0, b.heightRatio) : 0;
          const height = b.value > 0 ? Math.max(2, ratio * barHeight) : 0;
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
        {middleLabel !== undefined ? (
          <Text style={[styles.footerText, styles.footerMid, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            {middleLabel}
          </Text>
        ) : null}
        <Text style={[styles.footerText, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {toLabel}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: "row", alignItems: "flex-end" },
  bar: { flex: 1, borderRadius: 3 },
  targetLine: { position: "absolute", left: 0, right: 0, height: 2, flexDirection: "row", gap: 4, overflow: "hidden" },
  dash: { width: 6, height: 2 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  footerText: { fontFamily: fontFamily.body, fontSize: 12, fontVariant: ["tabular-nums"] },
  footerMid: { flexShrink: 1, textAlign: "center" },
});
