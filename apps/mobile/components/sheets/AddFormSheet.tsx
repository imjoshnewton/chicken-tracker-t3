import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ExpenseComposer } from "../../hooks/useExpenseComposer";
import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "../ui";
import { ExpenseForm } from "./AddSheet";

type AddFormSheetProps = {
  composer: ExpenseComposer;
  visible: boolean;
  /** Close button, swipe down or Android back; never called while a save is in flight. */
  onClose(): void;
};

/** The wide-window presenter: Add in a native iOS form sheet, with the same title row and form as the bottom sheet. */
export function AddFormSheet({ composer, visible, onClose }: AddFormSheetProps) {
  const { colors, type } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const close = () => {
    if (!composer.saving) onClose();
  };

  return (
    <Modal
      visible={visible}
      presentationStyle="formSheet"
      animationType="slide"
      allowSwipeDismissal={!composer.saving}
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
            {`Add to ${composer.flockName ?? "your flock"}`}
          </Text>
          <IconButton icon="close" onPress={close} accessibilityLabel="Close" disabled={composer.saving} />
        </View>
        {composer.draft ? (
          <ExpenseForm
            draft={composer.draft}
            today={composer.today}
            saving={composer.saving}
            showPicker={composer.showPicker}
            onPatch={composer.patch}
            onTogglePicker={composer.togglePicker}
            onSave={() => void composer.save(onClose)}
            TextInputComponent={TextInput}
          />
        ) : null}
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flex: 1 },
});
