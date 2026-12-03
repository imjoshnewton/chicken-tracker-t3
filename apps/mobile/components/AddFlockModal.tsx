import React from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TextInput,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { trpc } from "../lib/trpc";
import { showErrorToast } from "../lib/toast";
import { useTheme } from "../providers/ThemeProvider";
import { Chip, IconButton, PrimaryButton } from "./ui";

const FLOCK_TYPES = [
  { value: "chickens", label: "Chickens" },
  { value: "ducks", label: "Ducks" },
  { value: "quail", label: "Quail" },
  { value: "other", label: "Other" },
];

interface AddFlockModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function AddFlockModal({ visible, onClose }: AddFlockModalProps) {
  const { colors, type, radius } = useTheme();
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [flockType, setFlockType] = React.useState("chickens");

  const utils = trpc.useContext();
  const createFlock = trpc.flocks.createFlock.useMutation({
    onSuccess: () => {
      utils.flocks.getFlocks.invalidate();
    },
    onError: () => showErrorToast("Failed to create flock"),
  });

  const resetForm = () => {
    setName("");
    setDescription("");
    setFlockType("chickens");
  };

  React.useEffect(() => {
    if (!visible) resetForm();
  }, [visible]);

  const handleSubmit = () => {
    if (!name.trim()) { showErrorToast("Enter a flock name"); return; }
    createFlock.mutate({
      name: name.trim(),
      description: description.trim(),
      type: flockType,
      imageUrl: null,
    });
    onClose();
  };

  const inputStyle = [
    type.body,
    styles.input,
    { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.input, color: colors.text },
  ];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: colors.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={[styles.header, { borderBottomColor: colors.divider }]}>
          <Text accessibilityRole="header" style={[type.pushedTitle, styles.title, { color: colors.primary }]}>
            New Flock
          </Text>
          <IconButton icon="close" onPress={onClose} accessibilityLabel="Cancel" />
        </View>

        <ScrollView style={styles.form} contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
          <Text style={[type.label, { color: colors.textAccent }]}>Flock name</Text>
          <TextInput
            style={inputStyle}
            placeholder="e.g. Backyard Flock"
            value={name}
            onChangeText={setName}
            placeholderTextColor={colors.textMuted}
            autoFocus
            accessibilityLabel="Flock name"
          />

          <Text style={[type.label, styles.gap, { color: colors.textAccent }]}>Description</Text>
          <TextInput
            style={[inputStyle, styles.textArea]}
            multiline
            numberOfLines={3}
            placeholder="Describe your flock..."
            value={description}
            onChangeText={setDescription}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Description"
          />

          <Text style={[type.label, styles.gap, { color: colors.textAccent }]}>Type</Text>
          <View style={styles.typeSelector}>
            {FLOCK_TYPES.map((t) => (
              <Chip key={t.value} label={t.label} selected={flockType === t.value} onPress={() => setFlockType(t.value)} />
            ))}
          </View>

          <View style={styles.gap}>
            <PrimaryButton
              label="Create flock"
              onPress={handleSubmit}
              disabled={!name.trim()}
              loading={createFlock.isPending}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1 },
  title: { flex: 1 },
  form: { flex: 1 },
  formContent: { padding: 20, gap: 8 },
  gap: { marginTop: 12 },
  input: { padding: 16, borderWidth: 1 },
  textArea: { minHeight: 80, textAlignVertical: "top" },
  typeSelector: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
