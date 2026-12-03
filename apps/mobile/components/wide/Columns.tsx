import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** Wide pages' column row: wraps to a single column when the columns' bases no longer fit. */
export function Columns({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Column({ basis, grow = 1, children }: { basis: number; grow?: number; children: ReactNode }) {
  return <View style={[styles.column, { flexBasis: basis, flexGrow: grow }]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 20 },
  column: { flexShrink: 1, minWidth: 0, gap: 20 },
});
