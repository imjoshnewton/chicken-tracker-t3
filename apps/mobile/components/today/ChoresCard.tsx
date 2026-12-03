import { StyleSheet, Text, View } from "react-native";

import type { CompletionState } from "../../lib/choreCompletions";
import { choreRowView, choresLeft } from "../../lib/choreRows";
import type { ChoreItem, ChoreTask } from "../../lib/today";
import { useTheme } from "../../providers/ThemeProvider";
import { Card, ChoreCheckbox, Row } from "../ui";

type ChoresCardProps = {
  items: ChoreItem[];
  states: Record<string, CompletionState>;
  onToggle(task: ChoreTask): void;
  onOpen(task: ChoreTask): void;
};

export function ChoresCard({ items, states, onToggle, onOpen }: ChoresCardProps) {
  const { colors, type, space } = useTheme();
  const { left, total } = choresLeft(items, states);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[type.section, { color: colors.primary }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
          Chores
        </Text>
        {total > 0 ? (
          <Text style={[type.body, styles.count, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
            {`${left} of ${total} left`}
          </Text>
        ) : null}
      </View>
      <Card padded={false} style={{ paddingHorizontal: space.cardX }}>
        {items.length === 0 ? (
          <Text style={[type.body, styles.empty, { color: colors.textMuted }]}>Nothing due today</Text>
        ) : (
          items.map((item, i) => {
            const view = choreRowView(item, states[item.task.id]);
            return (
              <Row
                key={item.task.id}
                title={item.task.title}
                meta={item.meta}
                metaTone={view.metaTone}
                done={view.done}
                divider={i < items.length - 1}
                leadingInteractive
                leading={
                  <ChoreCheckbox
                    checked={view.checked}
                    disabled={!view.checkboxEnabled}
                    onPress={() => onToggle(item.task)}
                    accessibilityLabel={view.checkboxLabel}
                  />
                }
                onPress={() => onOpen(item.task)}
                disabled={!view.openable}
                accessibilityLabel={`${item.task.title}, ${item.meta}`}
                accessibilityHint={view.hint}
              />
            );
          })
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 8,
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  count: { fontSize: 13, fontVariant: ["tabular-nums"] },
  empty: { paddingVertical: 14 },
});
