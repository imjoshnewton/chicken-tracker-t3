import type { ReactNode } from "react";
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "../ui";

type AddFormSheetProps = {
  title: string;
  /** While true the sheet can't be dismissed. */
  busy: boolean;
  visible: boolean;
  /** Close button, swipe down or Android back; never called while busy. */
  onClose(): void;
  /** The body, given this sheet's close and its text input. */
  children(close: () => void, TextInputComponent: typeof TextInput): ReactNode;
};

/** The wide-window presenter: Add in a native iOS form sheet, with the same title row and body as the bottom sheet. */
export function AddFormSheet({ title, busy, visible, onClose, children }: AddFormSheetProps) {
  const { colors, type } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      visible={visible}
      presentationStyle="formSheet"
      animationType="slide"
      allowSwipeDismissal={!busy}
      onRequestClose={close}
    >
      <ScrollView
        accessibilityViewIsModal
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        style={{ backgroundColor: colors.sheet }}
        contentContainerStyle={[styles.content, { paddingTop: 24 + top, paddingBottom: 20 + bottom }]}
      >
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            style={[type.pushedTitle, styles.title, { color: colors.primary }]}
            maxFontSizeMultiplier={1.4}
          >
            {title}
          </Text>
          <IconButton icon="close" onPress={close} accessibilityLabel="Close" disabled={busy} />
        </View>
        {/* A save's success closes through onClose directly, before busy clears. */}
        {children(onClose, TextInput)}
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flex: 1 },
});
