import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** Wide pages' column row: wraps to a single column when the columns' bases no longer fit. */
/** `stretch` makes the columns in a line share the tallest one's height (Summary: headline beside the chart). */
export function Columns({ children, stretch = false }: { children: ReactNode; stretch?: boolean }) {
  return <View style={[styles.row, stretch && styles.stretch]}>{children}</View>;
}

export function Column({ basis, grow = 1, children }: { basis: number; grow?: number; children: ReactNode }) {
  return <View style={[styles.column, { flexBasis: basis, flexGrow: grow }]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 20 },
  stretch: { alignItems: "stretch" },
  column: { flexShrink: 1, minWidth: 0, gap: 20 },
});
