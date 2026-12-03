import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { spokenValue } from "../../lib/money";
import type { Tile } from "../../lib/wide";
import { useTheme } from "../../providers/ThemeProvider";

/** A wrapping row of stat tiles, each one accessibility element with a sentence label. */
export function StatTiles({ tiles }: { tiles: Tile[] }) {
  const { colors, hero } = useTheme();
  return (
    <View style={styles.row}>
      {tiles.map((t) => {
        const isHero = t.variant === "hero";
        const labelColor = isHero ? hero.muted : colors.textAccent;
        const valueColor = isHero ? hero.text : t.valueTone === "warm" ? colors.warmText : colors.primary;
        return (
          <View
            key={t.key}
            accessible
            accessibilityLabel={[t.label, spokenValue(t.value), t.sub].filter((part) => part.trim() !== "").join(", ")}
            style={[
              styles.tile,
              isHero
                ? { backgroundColor: hero.bg }
                : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.label, { color: labelColor }]} maxFontSizeMultiplier={1.4}>
              {t.label}
            </Text>
            <Text style={[styles.value, { color: valueColor }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {t.value}
            </Text>
            <Text style={[styles.sub, { color: labelColor }]} maxFontSizeMultiplier={1.4}>
              {t.sub}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { flexBasis: 150, flexGrow: 1, borderRadius: 20, padding: 16, gap: 4 },
  label: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  value: { fontFamily: fontFamily.display, fontSize: 28, fontVariant: ["tabular-nums"] },
  sub: { fontFamily: fontFamily.body, fontSize: 13 },
});
