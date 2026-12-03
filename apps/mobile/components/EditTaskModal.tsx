import React from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import DateTimePicker from "@react-native-community/datetimepicker";
import { trpc } from "../lib/trpc";
import { showErrorToast } from "../lib/toast";
import { useTheme } from "../providers/ThemeProvider";
import { Chip } from "./ui";
import { pressedStyle } from "./ui/pressed";

const RECURRENCE_OPTIONS = [
  { value: "", label: "None" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

interface EditTaskModalProps {
  visible: boolean;
  onClose: () => void;
  task: any;
}

export default function EditTaskModal({ visible, onClose, task }: EditTaskModalProps) {
  const { colors, type, radius, scheme } = useTheme();
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [dueDate, setDueDate] = React.useState(new Date());
  const [recurrence, setRecurrence] = React.useState("");
  const utils = trpc.useContext();

  React.useEffect(() => {
    if (task) {
      setTitle(task.title ?? "");
      setDescription(task.description ?? "");
      setDueDate(task.dueDate ? new Date(task.dueDate) : new Date());
      setRecurrence(task.recurrence ?? "");
    }
  }, [task]);

  const updateTask = trpc.tasks.updateTask.useMutation({
    onSuccess: () => { utils.flocks.getFlock.invalidate(); },
    onError: () => showErrorToast("Failed to update task"),
  });

  const deleteTask = trpc.tasks.deleteTask.useMutation({
    onSuccess: () => { utils.flocks.getFlock.invalidate(); },
    onError: () => showErrorToast("Failed to delete task"),
  });

  const handleSave = () => {
    if (!title.trim()) { showErrorToast("Enter a task title"); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    updateTask.mutate({
      id: task.id,
      title: title.trim(),
      description: description.trim(),
      dueDate,
      recurrence,
      status: task.completed ? "Complete" : "Incomplete",
      completed: task.completed ?? false,
    });
    onClose();
  };

  const handleDelete = () => {
    Alert.alert("Delete Task", `Delete "${task.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          deleteTask.mutate({ id: task.id });
        },
      },
    ]);
  };

  const isSaving = updateTask.isPending || deleteTask.isPending;
  const saveDisabled = isSaving || !title.trim();
  const inputStyle = [
    type.body,
    styles.input,
    {
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radius.input,
    },
  ];
  const label = (text: string) => (
    <Text style={[type.label, styles.label, { color: colors.textAccent }]}>{text}</Text>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: colors.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={[styles.header, { borderBottomColor: colors.divider }]}>
          <Pressable
            onPress={onClose}
            accessibilityLabel="Cancel"
            accessibilityRole="button"
            style={({ pressed }) => [styles.headerButton, pressed && pressedStyle.pressed]}
          >
            <Text style={[type.body, { fontSize: 16, color: colors.textMuted }]}>Cancel</Text>
          </Pressable>
          <Text style={[type.section, { color: colors.text }]} accessibilityRole="header">
            Edit Task
          </Text>
          <Pressable
            onPress={handleSave}
            disabled={saveDisabled}
            accessibilityLabel="Save task"
            accessibilityRole="button"
            accessibilityState={{ disabled: saveDisabled, busy: isSaving }}
            style={({ pressed }) => [styles.headerButton, styles.headerEnd, pressed && pressedStyle.pressed]}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={[type.label, { fontSize: 16, color: colors.primary }, !title.trim() && styles.dim]}>
                Save
              </Text>
            )}
          </Pressable>
        </View>
        <ScrollView style={styles.flex} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
          {label("Title")}
          <TextInput
            style={inputStyle}
            value={title}
            onChangeText={setTitle}
            placeholder="Task title"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Task title"
          />

          {label("Description")}
          <TextInput
            style={[inputStyle, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="Optional description"
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={3}
            accessibilityLabel="Task description"
          />

          {label("Due Date")}
          <DateTimePicker
            value={dueDate}
            mode="date"
            display="default"
            onChange={(_, date) => date && setDueDate(date)}
            themeVariant={scheme}
            accentColor={colors.primary}
            style={styles.datePicker}
          />

          {label("Recurrence")}
          <View style={styles.chips}>
            {RECURRENCE_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={recurrence === opt.value}
                onPress={() => setRecurrence(opt.value)}
              />
            ))}
          </View>

          <Pressable
            onPress={handleDelete}
            accessibilityLabel="Delete task"
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.deleteButton,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.input },
              pressed && pressedStyle.pressed,
            ]}
          >
            <Text style={[type.label, { fontSize: 16, color: colors.warmText }]}>Delete Task</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  headerButton: { minWidth: 64, minHeight: 44, paddingHorizontal: 8, justifyContent: "center" },
  headerEnd: { alignItems: "flex-end" },
  dim: { opacity: 0.4 },
  bodyContent: { padding: 20 },
  label: { marginBottom: 6, marginTop: 16 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 13 },
  textArea: { height: 88, textAlignVertical: "top" },
  datePicker: { alignSelf: "flex-start" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  deleteButton: { marginTop: 32, minHeight: 52, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
