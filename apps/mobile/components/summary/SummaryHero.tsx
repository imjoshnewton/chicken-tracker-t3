import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { summaryHeadline } from "../../lib/summary";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

type SummaryHeroProps = {
  headline: ReturnType<typeof summaryHeadline>;
  /** `large`: the wide layout's 96 pt total, filling its column's height with the text centred. */
  size?: "default" | "large";
  /** The season note under the headline, shown only when there is a target. */
  note?: string | null;
};

/** The month's headline: who laid, the total, and the rate against the breed target. One accessibility element. */
export function SummaryHero({ headline, size = "default", note }: SummaryHeroProps) {
  const { colors } = useTheme();
  const large = size === "large";
  return (
    <Card padded={false} style={[styles.card, large && styles.cardLarge]}>
      <View accessible accessibilityLabel={note ? `${headline.accessibilityLabel}. ${note}` : headline.accessibilityLabel} style={styles.inner}>
        <Text style={[styles.caption, { color: colors.textAccent }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {headline.caption}
        </Text>
        <View style={[styles.totalRow, large && styles.totalRowLarge]}>
          <Text
            style={[styles.total, large && styles.totalLarge, { color: colors.primary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            // Wide: a long total shrinks to fit the 300 pt column (down to 48 pt) instead of clipping.
            adjustsFontSizeToFit={large}
            minimumFontScale={large ? 0.5 : undefined}
          >
            {headline.total}
          </Text>
          <Text style={[styles.unit, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
            eggs
          </Text>
        </View>
        <Text style={[styles.line, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
          {headline.line}
        </Text>
        {note ? (
          <Text style={[styles.note, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            {note}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 18 },
  inner: { gap: 6 },
  caption: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  totalRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  total: { fontFamily: fontFamily.display, fontSize: 64, lineHeight: 64, fontVariant: ["tabular-nums"] },
  cardLarge: { flex: 1, padding: 20, justifyContent: "center" },
  totalLarge: { fontSize: 96, lineHeight: 96, flexShrink: 1 },
  totalRowLarge: { flexWrap: "wrap" },
  unit: { fontFamily: fontFamily.body, fontSize: 16 },
  note: { fontFamily: fontFamily.body, fontSize: 13 },
  line: { fontFamily: fontFamily.body, fontSize: 14, fontVariant: ["tabular-nums"] },
});
