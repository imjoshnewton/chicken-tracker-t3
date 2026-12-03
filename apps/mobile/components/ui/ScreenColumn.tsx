import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useIsWide } from "../../hooks/useIsWide";
import { columnFrame } from "../../lib/layout";

/** Phone: a centred 640 pt column. Wide (iPad): the left-aligned content frame next to the sidebar. */
export function ScreenColumn({
  children,
  style,
  wideMaxWidth,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  wideMaxWidth?: number;
}) {
  const wide = useIsWide();
  return (
    <View style={[styles.column, style, columnFrame(wide, wideMaxWidth)]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { width: "100%" },
});
