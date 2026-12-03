import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { NO_VALUE, formatMoney, formatPerDozen, spokenValue } from "../../lib/money";
import { useTheme } from "../../providers/ThemeProvider";

type TrendStatsProps = {
  perDozen: number | null;
  dozens: number;
  spent: number;
  spentNote: string;
  layRate: number | null;
};

type CellProps = {
  label: string;
  value: string;
  note: string;
  fill: string;
  border: string | null;
  labelColor: string;
  valueColor: string;
  noteColor: string;
};

function Cell({ label, value, note, fill, border, labelColor, valueColor, noteColor }: CellProps) {
  return (
    <View
      style={[styles.cell, { backgroundColor: fill }, border ? { borderWidth: 1, borderColor: border } : null]}
      accessible
      accessibilityLabel={`${label}, ${spokenValue(value)}, ${note}`}
    >
      <Text style={[styles.label, { color: labelColor }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
      <Text
        style={[styles.value, { color: valueColor }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={1.2}
      >
        {value}
      </Text>
      <Text style={[styles.note, { color: noteColor }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
        {note}
      </Text>
    </View>
  );
}

export function TrendStats({ perDozen, dozens, spent, spentNote, layRate }: TrendStatsProps) {
  const { colors, hero } = useTheme();
  const plain = {
    fill: colors.surface,
    border: colors.border,
    labelColor: colors.textAccent,
    noteColor: colors.textMuted,
  };
  const safeDozens = Number.isFinite(dozens) ? dozens : 0;
  return (
    <View style={styles.row}>
      <Cell
        label="Per dozen"
        value={formatPerDozen(perDozen)}
        note={`${safeDozens.toFixed(1)} dozen`}
        fill={hero.bg}
        border={null}
        labelColor={hero.muted}
        valueColor={hero.text}
        noteColor={hero.muted}
      />
      <Cell
        label="Spent"
        value={formatMoney(spent, { whole: true })}
        note={spentNote || "No expenses"}
        valueColor={colors.warmText}
        {...plain}
      />
      <Cell
        label="Lay rate"
        value={layRate === null ? NO_VALUE : `${layRate}%`}
        note="per hen a day"
        valueColor={colors.primary}
        {...plain}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  cell: { flex: 1, minWidth: 0, borderRadius: 20, padding: 12, gap: 2 },
  label: { fontFamily: fontFamily.body, fontSize: 13 },
  value: { fontFamily: fontFamily.display, fontSize: 26, fontVariant: ["tabular-nums"] },
  note: { fontFamily: fontFamily.body, fontSize: 12 },
});
