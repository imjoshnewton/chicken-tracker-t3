import { StyleSheet, Text, View } from "react-native";

import { weekChartValue, type WeekBar } from "../../lib/today";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

type WeekCardProps = { bars: WeekBar[]; percent: number | null };

const BAR_AREA = 44;

export function WeekCard({ bars, percent }: WeekCardProps) {
  const { colors, hero, type } = useTheme();
  const numberColor = (isToday: boolean) => (isToday ? colors.warmText : colors.text);

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.header}>
        <Text style={[type.section, { color: colors.primary }]} accessibilityRole="header">
          Last 7 days
        </Text>
        {percent !== null ? (
          <Text style={[styles.percent, { color: colors.textAccent }]}>{`${percent}% of breed target`}</Text>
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
            <Text key={b.date} style={[styles.number, { color: numberColor(b.isToday) }]}>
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
            >
              {b.dayLetter}
            </Text>
          ))}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  percent: { fontSize: 13, fontVariant: ["tabular-nums"] },
  chart: { gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  barsRow: { height: BAR_AREA, alignItems: "flex-end" },
  barSlot: { flex: 1, justifyContent: "flex-end" },
  bar: { width: "100%", borderRadius: 6 },
  number: { flex: 1, textAlign: "center", fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  letter: { flex: 1, textAlign: "center", fontSize: 12 },
  letterToday: { fontWeight: "600" },
});
