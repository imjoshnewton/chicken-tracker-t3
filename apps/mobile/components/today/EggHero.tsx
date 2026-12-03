import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { LogStatus } from "../../lib/logStatus";
import { useTheme } from "../../providers/ThemeProvider";
import { IconButton, PrimaryButton, StatStrip } from "../ui";
import { pressedStyle } from "../ui/pressed";

type EggHeroProps = {
  count: number;
  onChange(n: number): void;
  onOpenPad(): void;
  /** `target` is null until the flock (and its breeds) has loaded. */
  readouts: { yesterday: number; average: number; target: number | null };
  status: LogStatus;
  onLog(): void;
  logging: boolean;
  onAddDetails(): void;
};

export function EggHero({ count, onChange, onOpenPad, readouts, status, onLog, logging, onAddDetails }: EggHeroProps) {
  const { hero, radius, type } = useTheme();

  // While a log is saving the count is frozen, so the hero can't show one number and save another.
  const step = (delta: 1 | -1) => {
    if (logging) return;
    const next = Math.max(0, count + delta);
    if (next === count) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(next);
  };

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "increment") step(1);
    else if (e.nativeEvent.actionName === "decrement") step(-1);
  };

  return (
    <View style={[styles.card, { backgroundColor: hero.bg, borderRadius: radius.hero }]}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: hero.text }]} accessibilityRole="header">
          Today's eggs
        </Text>
        <View style={[styles.pill, { backgroundColor: hero.inset }]}>
          <Text style={[styles.pillText, { color: hero.text }]} numberOfLines={1}>
            {status.pill}
          </Text>
        </View>
      </View>

      <View style={styles.countRow}>
        <IconButton
          icon="minus"
          variant="heroInset"
          size={56}
          onPress={() => step(-1)}
          disabled={count <= 0 || logging}
          accessibilityLabel="One fewer egg"
        />
        <Pressable
          onPress={onOpenPad}
          disabled={logging}
          accessibilityState={{ disabled: logging }}
          accessibilityRole="adjustable"
          accessibilityLabel="Today's egg count"
          accessibilityHint="Opens a number pad"
          accessibilityValue={{ now: count }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={onAccessibilityAction}
          style={({ pressed }) => [styles.countPress, pressed && pressedStyle.pressed]}
        >
          <Text
            style={[type.heroCount, styles.count, { color: hero.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1}
          >
            {count}
          </Text>
        </Pressable>
        <IconButton
          icon="plus"
          variant="heroInset"
          size={56}
          onPress={() => step(1)}
          disabled={logging}
          accessibilityLabel="One more egg"
        />
      </View>

      <StatStrip
        variant="hero"
        items={[
          { label: "Yesterday", value: String(readouts.yesterday) },
          { label: "7-day avg", value: readouts.average.toFixed(1) },
          { label: "Target", value: readouts.target === null ? "…" : readouts.target > 0 ? String(readouts.target) : "–", tone: "action" },
        ]}
      />

      <PrimaryButton label={status.button} onPress={onLog} disabled={status.buttonDisabled} loading={logging} />

      <Pressable
        onPress={onAddDetails}
        disabled={logging}
        accessibilityRole="link"
        accessibilityLabel="Add details"
        accessibilityState={{ disabled: logging }}
        style={({ pressed }) => [
          styles.detailsLink,
          logging && styles.detailsDisabled,
          pressed && !logging && pressedStyle.pressed,
        ]}
      >
        <Text style={[type.label, { color: hero.muted }]}>Add details</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 12 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 14 },
  pill: { borderRadius: 12, paddingVertical: 4, paddingHorizontal: 10, flexShrink: 1 },
  pillText: { fontFamily: fontFamily.bodyMedium, fontSize: 12 },
  countRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  countPress: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 80 },
  count: { fontVariant: ["tabular-nums"], textAlign: "center" },
  detailsDisabled: { opacity: 0.5 },
  detailsLink: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: -4 },
});
