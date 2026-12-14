import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { weekChartValue, type WeekBar } from "../../lib/today";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

type WeekCardProps = { bars: WeekBar[]; percent: number | null; note?: string | null };

const BAR_AREA = 44;

export function WeekCard({ bars, percent, note }: WeekCardProps) {
  const { colors, hero } = useTheme();
  const numberColor = (isToday: boolean) => (isToday ? colors.warmText : colors.text);

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.primary }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
          Last 7 days
        </Text>
        {percent !== null ? (
          <Text style={[styles.percent, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>{`${percent}% of breed target`}</Text>
        ) : null}
      </View>
      <View
        style={styles.chart}
        accessible
        accessibilityRole="image"
        accessibilityLabel="Last 7 days"
        accessibilityValue={{ text: weekChartValue(bars, percent) }}
      >
        <View style={styles.row}>
          {bars.map((b) => (
            <Text key={b.date} style={[styles.number, { color: numberColor(b.isToday) }]} maxFontSizeMultiplier={1.4}>
              {b.value}
            </Text>
          ))}
        </View>
        <View style={[styles.row, styles.barsRow]}>
          {bars.map((b) => (
            <View key={b.date} style={styles.barSlot}>
              <View
                style={[
                  styles.bar,
                  b.pending
                    ? { borderWidth: 2, borderStyle: "dashed", borderColor: hero.warm, height: Math.max(4, b.heightRatio * BAR_AREA) }
                    : { backgroundColor: colors.sage, height: b.value > 0 ? Math.max(2, b.heightRatio * BAR_AREA) : 0 },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.row}>
          {bars.map((b) => (
            <Text
              key={b.date}
              style={[
                styles.letter,
                { color: b.isToday ? colors.warmText : colors.textMuted },
                b.isToday && styles.letterToday,
              ]}
              maxFontSizeMultiplier={1.4}
            >
              {b.dayLetter}
            </Text>
          ))}
        </View>
      </View>
      {note ? (
        <Text style={[styles.note, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {note}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  header: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, alignItems: "baseline", justifyContent: "space-between" },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 14 },
  percent: { fontFamily: fontFamily.body, fontSize: 13, fontVariant: ["tabular-nums"] },
  note: { fontFamily: fontFamily.body, fontSize: 13 },
  chart: { gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  barsRow: { height: BAR_AREA, alignItems: "flex-end" },
  barSlot: { flex: 1, justifyContent: "flex-end" },
  bar: { width: "100%", borderRadius: 6 },
  number: { flex: 1, textAlign: "center", fontFamily: fontFamily.bodySemi, fontSize: 13, fontVariant: ["tabular-nums"] },
  letter: { flex: 1, textAlign: "center", fontFamily: fontFamily.body, fontSize: 12 },
  letterToday: { fontFamily: fontFamily.bodySemi },
});
