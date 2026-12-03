import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";

type BarRowProps = {
  label: string;
  value: string;
  /** Fill as a share of the track; clamped to 0–1, and a non-finite ratio draws an empty bar. */
  ratio: number;
  color: string;
  divider: boolean;
  accessibilityLabel: string;
};

/** A labelled value over a thin bar (Summary spending and breeds). One accessibility element. */
export function BarRow({ label, value, ratio, color, divider, accessibilityLabel }: BarRowProps) {
  const { colors } = useTheme();
  const fill = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.row, divider && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}
    >
      <View style={styles.line}>
        {/* Capped like Trends' breed rates: uncapped, the largest sizes broke the label mid-word beside the value. */}
        <Text style={[styles.label, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {label}
        </Text>
        <Text style={[styles.value, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {value}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.track }]}>
        {fill > 0 ? <View style={[styles.fill, { width: `${fill * 100}%`, backgroundColor: color }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 10, gap: 6 },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12 },
  label: { flexShrink: 1, fontFamily: fontFamily.bodySemi, fontSize: 15 },
  value: { flexShrink: 0, fontFamily: fontFamily.display, fontSize: 15, fontVariant: ["tabular-nums"] },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
});
