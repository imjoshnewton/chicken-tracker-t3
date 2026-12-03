import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { ChoreScheduleRow } from "../../lib/wide";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";
import { pressedStyle } from "../ui/pressed";
import { useFlockTableLayout } from "./useFlockTableLayout";

type RecurringChoresCardProps = {
  rows: ChoreScheduleRow[];
  onOpen(id: string): void;
  onAdd(): void;
  /** True while the chore has a pending completion (saving, or a tick in its undo window). */
  pending: (id: string) => boolean;
};

/** The wide Flock page's Recurring chores card: each chore's title, how often it repeats and when it's next due. */
export function RecurringChoresCard({ rows, onOpen, onAdd, pending }: RecurringChoresCardProps) {
  const { colors, type } = useTheme();
  const { layout, onLayout } = useFlockTableLayout();
  const stacked = layout === "stacked";

  return (
    <Card padded={false} style={styles.card}>
      <View onLayout={onLayout} style={styles.inner}>
        <View style={styles.header}>
          <Text
            accessibilityRole="header"
            style={[type.section, styles.title, { color: colors.primary }]}
            maxFontSizeMultiplier={1.4}
          >
            Recurring chores
          </Text>
          <Pressable
            onPress={onAdd}
            accessibilityRole="button"
            accessibilityLabel="Add chore"
            hitSlop={{ left: 8, right: 8 }}
            style={({ pressed }) => [styles.add, pressed && pressedStyle.pressed]}
          >
            <Text style={[styles.addText, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
              Add chore
            </Text>
          </Pressable>
        </View>
        {rows.length === 0 ? (
          <Text style={[type.body, styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            No recurring chores
          </Text>
        ) : (
          <View>
            {rows.map((row) => {
              const disabled = pending(row.id);
              const recurrence = (
                <Text
                  style={[styles.meta, !stacked && styles.recurrence, { color: colors.textAccent }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.4}
                >
                  {row.recurrence}
                </Text>
              );
              const next = (
                <Text
                  style={[
                    styles.meta,
                    !stacked && styles.next,
                    { color: row.overdue ? colors.warmText : colors.textMuted },
                  ]}
                  numberOfLines={stacked ? undefined : 2}
                  maxFontSizeMultiplier={1.4}
                >
                  {row.next}
                </Text>
              );
              return (
                <Pressable
                  key={row.id}
                  onPress={() => onOpen(row.id)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.title}, ${row.recurrence}, ${row.next}`}
                  accessibilityHint="Edit chore"
                  accessibilityState={{ disabled }}
                  style={({ pressed }) => [
                    styles.row,
                    { borderTopColor: colors.divider },
                    pressed && !disabled && pressedStyle.pressed,
                    disabled && styles.disabled,
                  ]}
                >
                  {stacked ? (
                    <View style={styles.main}>
                      <Text
                        style={[styles.choreTitle, { color: colors.text }]}
                        numberOfLines={2}
                        maxFontSizeMultiplier={1.4}
                      >
                        {row.title}
                      </Text>
                      <View style={styles.stackedMeta}>
                        {recurrence}
                        {next}
                      </View>
                    </View>
                  ) : (
                    <>
                      <Text
                        style={[styles.choreTitle, styles.main, { color: colors.text }]}
                        numberOfLines={2}
                        maxFontSizeMultiplier={1.4}
                      >
                        {row.title}
                      </Text>
                      {recurrence}
                      {next}
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24 },
  inner: { padding: 20, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flexShrink: 1, paddingVertical: 4 },
  add: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" },
  addText: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  empty: { paddingVertical: 12 },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  main: { flex: 1, minWidth: 0, gap: 2 },
  choreTitle: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  meta: { fontFamily: fontFamily.body, fontSize: 14, fontVariant: ["tabular-nums"] },
  recurrence: { width: 90, flexShrink: 1 },
  next: { width: 150, flexShrink: 1, textAlign: "right" },
  stackedMeta: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
  disabled: { opacity: 0.5 },
});
