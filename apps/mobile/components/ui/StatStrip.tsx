import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";

type StatStripProps =
  | {
      variant: "hero";
      items: { label: string; value: string; tone?: "default" | "action" }[];
    }
  | { variant: "surface"; items: { label: string; value: string }[] };

const HERO_SEPARATOR = "rgba(255,255,255,0.2)";

export function StatStrip(props: StatStripProps) {
  const { colors, hero, type } = useTheme();
  const isHero = props.variant === "hero";
  const items: { label: string; value: string; tone?: "default" | "action" }[] =
    props.items;

  const labelColor = isHero ? hero.muted : colors.textMuted;
  const separator = isHero ? HERO_SEPARATOR : colors.divider;

  return (
    <View
      accessible
      accessibilityLabel={items.map((i) => `${i.label} ${i.value}`).join(", ")}
      style={[
        styles.strip,
        isHero
          ? { backgroundColor: hero.strip, borderRadius: 16 }
          : {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 16,
            },
      ]}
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
                color: isHero
                  ? item.tone === "action"
                    ? colors.action
                    : hero.text
                  : colors.text,
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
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
  cell: { flex: 1, alignItems: "center", gap: 2 },
  value: { fontVariant: ["tabular-nums"] },
});
