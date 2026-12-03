import DateTimePicker from "@react-native-community/datetimepicker";
import { dateOnlyToLocalDate, formatDateOnly, toDateOnly, type DateOnly } from "@flocknerd/shared";
import type { Ref } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";

export const dateLabel = (date: DateOnly, today: DateOnly) =>
  date === today ? `Today, ${formatDateOnly(date, "MMM d")}` : formatDateOnly(date, "EEE, MMM d");

type DateRowProps = {
  date: DateOnly;
  today: DateOnly;
  disabled: boolean;
  showPicker: boolean;
  onDate(d: DateOnly): void;
  onTogglePicker(open?: boolean): void;
  /** The date pill, for moving focus to it (a date error). */
  pillRef?: Ref<View>;
  /** Read after the pill's label (a date error). */
  accessibilityHint?: string;
};

// Rendered inside a Sheet portal: everything arrives as props.
export function DateRow({
  date,
  today,
  disabled,
  showPicker,
  onDate,
  onTogglePicker,
  pillRef,
  accessibilityHint,
}: DateRowProps) {
  const { colors, type, radius, scheme } = useTheme();
  const pillLabel = dateLabel(date, today);
  return (
    <>
      <View
        style={[
          styles.dateRow,
          { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.input },
        ]}
      >
        <Text style={[type.body, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
          Date
        </Text>
        <Pressable
          ref={pillRef}
          onPress={() => onTogglePicker()}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Date, ${pillLabel}`}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ expanded: showPicker, disabled }}
          style={[styles.datePill, { backgroundColor: colors.surfaceMuted }]}
        >
          <Text style={[type.label, { fontSize: 14, color: colors.primary }]} maxFontSizeMultiplier={1.4}>
            {pillLabel}
          </Text>
        </Pressable>
      </View>
      {/* While saving, an open inline picker closes and its changes are ignored. */}
      {showPicker && !disabled ? (
        <DateTimePicker
          value={dateOnlyToLocalDate(date)}
          mode="date"
          maximumDate={dateOnlyToLocalDate(today)}
          display={Platform.OS === "ios" ? "inline" : "default"}
          // The app's appearance can differ from the system's; the inline calendar follows the app.
          themeVariant={scheme}
          onChange={(event, selected) => {
            if (Platform.OS !== "ios") onTogglePicker(false);
            if (disabled) return;
            if (event.type === "set" && selected) onDate(toDateOnly(selected));
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  dateRow: {
    minHeight: 48,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 14,
    paddingRight: 6,
  },
  datePill: { minHeight: 44, paddingHorizontal: 12, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
