import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";

type HeroItem = { label: string; value: string; tone?: "default" | "action" };

type StatStripProps =
  | { variant: "hero"; items: HeroItem[] }
  /** Stand-alone dark strip (Summary): hero fill, card radius. */
  | { variant: "card"; items: HeroItem[] }
  | { variant: "surface"; items: { label: string; value: string }[] };

export function StatStrip(props: StatStripProps) {
  const { colors, hero, type } = useTheme();
  const onHero = props.variant !== "surface";
  const items: HeroItem[] = props.items;

  const labelColor = onHero ? hero.muted : colors.textMuted;
  const separator = onHero ? hero.divider : colors.divider;

  const look =
    props.variant === "hero"
      ? { backgroundColor: hero.strip, borderRadius: 16 }
      : props.variant === "card"
        ? { backgroundColor: hero.bg, borderRadius: 20, paddingVertical: 12 }
        : {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 16,
          };

  return (
    <View
      accessible
      accessibilityLabel={items.map((i) => `${i.label} ${i.value}`).join(", ")}
      style={[styles.strip, look]}
    >
      {items.map((item, index) => (
        <View
          key={`${index}-${item.label}`}
          style={[
            styles.cell,
            index > 0 && { borderLeftWidth: 1, borderLeftColor: separator },
          ]}
        >
          <Text style={[type.meta, { color: labelColor }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {item.label}
          </Text>
          <Text
            style={[
              type.stat,
              styles.value,
              {
                color: onHero
                  ? item.tone === "action"
                    ? colors.action
                    : hero.text
                  : colors.text,
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            // Capped like the labels: uncapped, short values grew huge while longer ones ("29 of 30", "$3.36") shrank
            // to fit and ran into the separators and the strip's edge.
            maxFontSizeMultiplier={1.4}
          >
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", paddingVertical: 10 },
  cell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 },
  value: { fontVariant: ["tabular-nums"] },
});
