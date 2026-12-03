import { Pressable, StyleSheet, Text } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { RecurringChore } from "../../lib/flock";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";
import { pressedStyle } from "../ui/pressed";

type ChoreListProps = {
  chores: RecurringChore[];
  onPress(id: string): void;
  /** False while the chore has a pending completion (saving, or in Today's undo window). */
  isEditable(id: string): boolean;
};

export function ChoreList({ chores, onPress, isEditable }: ChoreListProps) {
  const { colors, type } = useTheme();
  return (
    <Card padded={false} style={styles.card}>
      {chores.length === 0 ? (
        <Text style={[type.body, styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          No recurring chores
        </Text>
      ) : (
        chores.map((chore, index) => {
          const editable = isEditable(chore.id);
          return (
            <Pressable
              key={chore.id}
              onPress={() => onPress(chore.id)}
              disabled={!editable}
              accessibilityRole="button"
              accessibilityLabel={`${chore.title}, ${chore.recurrenceLabel}. Edit chore`}
              accessibilityState={{ disabled: !editable }}
              style={({ pressed }) => [
                styles.row,
                index < chores.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
                pressed && editable && pressedStyle.pressed,
                !editable && styles.disabled,
              ]}
            >
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
                {chore.title}
              </Text>
              <Text
                style={[type.label, styles.label, { color: colors.textAccent }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
              >
                {chore.recurrenceLabel}
              </Text>
            </Pressable>
          );
        })
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 14 },
  empty: { paddingVertical: 16 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  title: { flex: 1, fontFamily: fontFamily.bodySemi, fontSize: 15 },
  label: { flexShrink: 0, fontFamily: fontFamily.body },
  disabled: { opacity: 0.5 },
});
