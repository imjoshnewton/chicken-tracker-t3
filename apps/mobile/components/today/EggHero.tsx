import { formatTarget } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { LogStatus } from "../../lib/logStatus";
import { useTheme } from "../../providers/ThemeProvider";
import { IconButton, PrimaryButton, StatStrip } from "../ui";
import { pressedStyle } from "../ui/pressed";
import { EggScene } from "./EggScene";

type EggHeroProps = {
  count: number;
  /** Eggs in the 3D carton or basket: logged today plus the draft. */
  eggs: number;
  /** A log was just confirmed; the eggs hop once. */
  justLogged: boolean;
  onChange(n: number): void;
  onOpenPad(): void;
  /** `target` is null until the flock (and its breeds) has loaded. */
  readouts: { yesterday: number; average: number; target: number | null };
  status: LogStatus;
  onLog(): void;
  /** The hero's own log request is in flight: spinner and busy on Log, everything else frozen. */
  logging: boolean;
  /** Another save holds the app-wide lock: every control is disabled, with no spinner. */
  locked?: boolean;
  onAddDetails(): void;
};

export function EggHero({
  count,
  eggs,
  justLogged,
  onChange,
  onOpenPad,
  readouts,
  status,
  onLog,
  logging,
  locked = false,
  onAddDetails,
}: EggHeroProps) {
  const { hero, radius, type } = useTheme();
  const frozen = logging || locked;
  // During a save the new total can arrive before the draft clears. Hold the scene so those eggs aren't drawn twice.
  const [sceneEggs, setSceneEggs] = useState(eggs);
  if (!frozen && sceneEggs !== eggs) setSceneEggs(eggs);

  // While a log is saving the count is frozen, so the hero can't show one number and save another.
  const step = (delta: 1 | -1) => {
    if (frozen) return;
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
        <Text style={[styles.title, { color: hero.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
          Today's eggs
        </Text>
        <View style={[styles.pill, { backgroundColor: hero.inset }]}>
          <Text style={[styles.pillText, { color: hero.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {status.pill}
          </Text>
        </View>
      </View>

      <EggScene eggs={sceneEggs} logged={justLogged} />

      <View style={styles.countRow}>
        <IconButton
          icon="minus"
          variant="heroInset"
          size={56}
          iconSize={22}
          iconStrokeWidth={2.5}
          onPress={() => step(-1)}
          disabled={count <= 0 || frozen}
          accessibilityLabel="One fewer egg"
        />
        <Pressable
          onPress={onOpenPad}
          disabled={frozen}
          accessibilityState={{ disabled: frozen }}
          accessibilityRole="adjustable"
          accessibilityLabel="Today's egg count"
          accessibilityHint="Opens a number pad"
          accessibilityValue={{ now: status.heroCount }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={onAccessibilityAction}
          style={({ pressed }) => [styles.countPress, pressed && pressedStyle.pressed]}
        >
          <Text
            // No lineHeight here: with adjustsFontSizeToFit on iOS it can shrink the number to a few points.
            style={[styles.count, { fontFamily: type.heroCount.fontFamily, fontSize: type.heroCount.fontSize, color: hero.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1}
          >
            {status.heroCount}
          </Text>
        </Pressable>
        <IconButton
          icon="plus"
          variant="heroInset"
          size={56}
          iconSize={22}
          iconStrokeWidth={2.5}
          onPress={() => step(1)}
          disabled={frozen}
          accessibilityLabel="One more egg"
        />
      </View>

      <StatStrip
        variant="hero"
        items={[
          { label: "Yesterday", value: String(readouts.yesterday) },
          { label: "7-day avg", value: readouts.average.toFixed(1) },
          { label: "Target", value: readouts.target === null ? "…" : readouts.target > 0 ? formatTarget(readouts.target) : "–", tone: "action" },
        ]}
      />

      <PrimaryButton label={status.button} onPress={onLog} disabled={status.buttonDisabled || locked} loading={logging} />

      <Pressable
        onPress={onAddDetails}
        disabled={frozen}
        accessibilityRole="link"
        accessibilityLabel="Add details"
        accessibilityState={{ disabled: frozen }}
        style={({ pressed }) => [
          styles.detailsLink,
          frozen && styles.detailsDisabled,
          pressed && !frozen && pressedStyle.pressed,
        ]}
      >
        <Text style={[type.label, { color: hero.muted }]} maxFontSizeMultiplier={1.6}>
          Add details
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 12 },
  // Wraps at large text sizes so the status pill drops below the title instead of collapsing.
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 14 },
  pill: { borderRadius: 12, paddingVertical: 4, paddingHorizontal: 10, flexShrink: 1 },
  pillText: { fontFamily: fontFamily.bodyMedium, fontSize: 12 },
  countRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  // 80 pt like the mockup's line-height; the number's natural line box (taller) overflows evenly.
  countPress: { flex: 1, alignItems: "center", justifyContent: "center", height: 80 },
  count: { fontVariant: ["tabular-nums"], textAlign: "center" },
  detailsDisabled: { opacity: 0.5 },
  detailsLink: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: -4 },
});
