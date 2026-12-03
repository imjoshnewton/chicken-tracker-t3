import {
  ONBOARDING_GROUP_MESSAGES,
  groupRowView,
  stepGroupCount,
  type GroupField,
  type GroupForm,
} from "@flocknerd/shared";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "../ui/IconButton";
import { pressedStyle } from "../ui/pressed";

/**
 * One breed group on the breeds step (Onboarding.html): the title and rate line open the group's sheet, and − / +
 * step its hen count in place. A group that failed Continue's check shows why under the row.
 */
export function GroupRow({
  form,
  error,
  disabled,
  onOpen,
  onStep,
}: {
  form: GroupForm;
  error: GroupField | null;
  disabled: boolean;
  onOpen: () => void;
  onStep: (delta: 1 | -1) => void;
}) {
  const { colors, type } = useTheme();
  const view = groupRowView(form);
  const count = view.countLabel.split(" ")[0];
  const message = error ? ONBOARDING_GROUP_MESSAGES[error] : null;

  const step = (delta: 1 | -1) => {
    onStep(delta);
    // The new count, worked out here as the reducer does, so the announcement never reads the stale form.
    const next = { ...form, countText: stepGroupCount(form, delta) };
    AccessibilityInfo.announceForAccessibility(groupRowView(next).countLabel);
  };

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: message ? colors.warmText : colors.border },
        ]}
      >
        <Pressable
          onPress={onOpen}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${view.title}, ${view.countLabel}, ${view.subtitle}`}
          accessibilityHint={message ?? undefined}
          accessibilityState={{ disabled }}
          style={({ pressed }) => [styles.body, pressed && !disabled && pressedStyle.pressed]}
        >
          <Text style={[type.label, styles.title, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
            {view.title}
          </Text>
          <Text style={[type.body, styles.subtitle, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            {view.subtitle}
          </Text>
        </Pressable>
        <IconButton
          icon="minus"
          variant="muted"
          iconSize={18}
          iconStrokeWidth={2.5}
          onPress={() => step(-1)}
          disabled={disabled}
          accessibilityLabel={`One fewer ${view.title}`}
        />
        <Text
          style={[type.pushedTitle, styles.count, { color: colors.primary }]}
          maxFontSizeMultiplier={1.3}
          accessible={false}
          importantForAccessibility="no"
        >
          {count}
        </Text>
        <IconButton
          icon="plus"
          variant="muted"
          iconSize={18}
          iconStrokeWidth={2.5}
          onPress={() => step(1)}
          disabled={disabled}
          accessibilityLabel={`One more ${view.title}`}
        />
      </View>
      {message ? (
        <Text
          style={[type.body, styles.error, { color: colors.warmText }]}
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={1.4}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 20,
    paddingTop: 10,
    paddingRight: 10,
    paddingBottom: 10,
    paddingLeft: 16,
  },
  body: { flexGrow: 1, flexShrink: 1, gap: 2, minHeight: 44, justifyContent: "center" },
  title: { fontSize: 16 },
  subtitle: { fontSize: 13 },
  count: { minWidth: 28, textAlign: "center", fontVariant: ["tabular-nums"] },
  error: { fontSize: 14, paddingHorizontal: 4 },
});
