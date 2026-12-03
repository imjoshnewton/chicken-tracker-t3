import DateTimePicker from "@react-native-community/datetimepicker";
import type { DateOnly } from "@flocknerd/shared";
import type { Ref } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { dueDayLabel, dueTimeLabel, fromPicked, pickerValue } from "../../lib/choreForm";
import { useTheme } from "../../providers/ThemeProvider";

type DueRowProps = {
  day: DateOnly;
  /** `"HH:mm"`, local. */
  time: string;
  today: DateOnly;
  disabled: boolean;
  picker: "date" | "time" | null;
  onPicker(p: "date" | "time" | null): void;
  onChange(p: { dueDay?: DateOnly; dueTime?: string }): void;
  /** The date pill, for moving accessibility focus to the row on a due error. */
  dateRef?: Ref<View>;
};

// Rendered inside a presenter: everything arrives as props.
/** The chore form's "First due" row: a date pill and a time pill, each opening its own inline picker. */
export function DueRow({ day, time, today, disabled, picker, onPicker, onChange, dateRef }: DueRowProps) {
  const { colors, type, radius, scheme } = useTheme();
  const dayLabel = dueDayLabel(day, today);
  const timeLabel = dueTimeLabel(time);
  // While saving, an open picker closes and its changes are ignored.
  const open = disabled ? null : picker;

  const pill = (mode: "date" | "time", label: string, a11y: string, ref?: Ref<View>) => (
    <Pressable
      ref={ref}
      onPress={() => onPicker(picker === mode ? null : mode)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ expanded: open === mode, disabled }}
      style={[styles.pill, { backgroundColor: colors.surfaceMuted }, disabled && styles.disabled]}
    >
      <Text style={[type.label, { fontSize: 14, color: colors.primary }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <>
      <View
        style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.input }]}
      >
        <Text style={[type.body, styles.label, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
          First due
        </Text>
        <View style={styles.pills}>
          {pill("date", dayLabel, `First due date, ${dayLabel}`, dateRef)}
          {pill("time", timeLabel, `First due time, ${timeLabel}`)}
        </View>
      </View>
      {open ? (
        <DateTimePicker
          key={open}
          value={pickerValue(day, time)}
          mode={open}
          display={Platform.OS === "ios" ? (open === "date" ? "inline" : "spinner") : "default"}
          // The app's appearance can differ from the system's; the picker follows the app.
          themeVariant={scheme}
          onChange={(event, selected) => {
            if (Platform.OS !== "ios") onPicker(null);
            if (disabled) return;
            if (event.type !== "set" || !selected) return;
            const picked = fromPicked(selected);
            // Each picker changes only its own half, so a skipped local time never moves the day.
            onChange(open === "date" ? { dueDay: picked.day } : { dueTime: picked.time });
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    borderWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 4,
    paddingLeft: 14,
    paddingRight: 6,
  },
  label: { flexShrink: 1 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { minHeight: 44, paddingHorizontal: 12, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.5 },
});
