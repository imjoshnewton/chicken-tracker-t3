import { useEffect } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "./pressed";
import { useTabBarInset } from "./useTabBarInset";

type UndoToastProps = { message: string; onUndo: () => void; visible: boolean };

export function UndoToast({ message, onUndo, visible }: UndoToastProps) {
  const { colors, hero, type } = useTheme();
  const { barTop } = useTabBarInset();

  useEffect(() => {
    if (visible)
      AccessibilityInfo.announceForAccessibility(`${message}. Undo available.`);
  }, [visible, message]);

  if (!visible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: barTop + 8 }]}
    >
      <View style={[styles.toast, { backgroundColor: hero.bg }]}>
        <Text style={[type.body, styles.message, { color: hero.text }]}>
          {message}
        </Text>
        <Pressable
          onPress={onUndo}
          accessibilityRole="button"
          accessibilityLabel="Undo"
          style={({ pressed }) => [
            styles.undo,
            pressed && pressedStyle.pressed,
          ]}
        >
          <Text style={[type.label, { color: colors.action }]}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  toast: {
    width: "100%",
    maxWidth: 640,
    borderRadius: 16,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingLeft: 16,
    paddingRight: 4,
  },
  message: { flex: 1 },
  undo: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
