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
import {
  dateOnlyToLocalDate,
  toDateOnly,
  todayDateOnly,
  utcTimestampToDateOnly,
  type DateOnly,
} from "@flocknerd/shared";
import { trpc } from "../lib/trpc";
import { nextDueDate } from "../lib/taskDue";
import { showErrorToast } from "../lib/toast";
import { useChoreCompletions } from "../providers/ChoreCompletionsProvider";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";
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
  // The due day is a local calendar day; the server stores timestamps in UTC.
  const [dueDay, setDueDay] = React.useState<DateOnly>(() => todayDateOnly());
  const [recurrence, setRecurrence] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const inFlight = React.useRef(false);
  const utils = trpc.useUtils();
  const { beginSave } = useCurrentFlock();
  const { controller: chores } = useChoreCompletions();
  // A chore with a pending completion (undo window or saving) can't be edited: the form's `completed` value
  // would overwrite it. The form doesn't open for one, and refuses to save or delete one.
  const isPending = () => !!task?.id && chores.state(task.id) !== null;

  React.useEffect(() => {
    if (visible && task?.id && chores.state(task.id) !== null) {
      showErrorToast("That chore is still saving. Try again in a moment.");
      onClose();
    }
  }, [visible, task, chores, onClose]);

  React.useEffect(() => {
    if (task) {
      setTitle(task.title ?? "");
      setDescription(task.description ?? "");
      setDueDay((task.dueDate && utcTimestampToDateOnly(task.dueDate)) || todayDateOnly());
      setRecurrence(task.recurrence ?? "");
    }
  }, [task]);

  const updateTask = trpc.tasks.updateTask.useMutation();
  const deleteTask = trpc.tasks.deleteTask.useMutation();

  // One request at a time; the form keeps its values and stays open until the server confirms.
  const run = async (request: () => Promise<unknown>, failure: string) => {
    if (inFlight.current) return;
    if (isPending()) {
      showErrorToast("That chore is still saving. Try again in a moment.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    const release = beginSave();
    let ok = false;
    try {
      try {
        await request();
        ok = true;
      } catch {
        showErrorToast(failure);
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void utils.flocks.getFlock.invalidate().catch(() => {});
      onClose();
    } finally {
      inFlight.current = false;
      setBusy(false);
      release(ok ? "ok" : "failed");
    }
  };

  const handleSave = () => {
    if (!title.trim()) { showErrorToast("Enter a task title"); return; }
    const payload = {
      id: task.id,
      title: title.trim(),
      description: description.trim(),
      // Same day: the stored instant goes back unchanged. New day: same local time of day on it.
      dueDate: nextDueDate(task.dueDate, dueDay),
      recurrence,
      status: task.completed ? "Complete" : "Incomplete",
      completed: task.completed ?? false,
    };
    void run(() => updateTask.mutateAsync(payload), "Failed to update task");
  };

  const handleDelete = () => {
    Alert.alert("Delete Task", `Delete "${task.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          const id = task.id;
          void run(() => deleteTask.mutateAsync({ id }), "Failed to delete task");
        },
      },
    ]);
  };

  const isSaving = busy;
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
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!inFlight.current) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: colors.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={[styles.header, { borderBottomColor: colors.divider }]}>
          <Pressable
            onPress={onClose}
            disabled={isSaving}
            accessibilityLabel="Cancel"
            accessibilityRole="button"
            accessibilityState={{ disabled: isSaving }}
            style={({ pressed }) => [styles.headerButton, pressed && pressedStyle.pressed, isSaving && styles.dim]}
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
            editable={!isSaving}
            placeholder="Task title"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Task title"
          />

          {label("Description")}
          <TextInput
            style={[inputStyle, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            editable={!isSaving}
            placeholder="Optional description"
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={3}
            accessibilityLabel="Task description"
          />

          {label("Due Date")}
          <DateTimePicker
            value={dateOnlyToLocalDate(dueDay)}
            mode="date"
            display="default"
            disabled={isSaving}
            onChange={(_, date) => date && setDueDay(toDateOnly(date))}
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
                disabled={isSaving}
                onPress={() => setRecurrence(opt.value)}
              />
            ))}
          </View>

          <Pressable
            onPress={handleDelete}
            disabled={isSaving}
            accessibilityLabel="Delete task"
            accessibilityRole="button"
            accessibilityState={{ disabled: isSaving }}
            style={({ pressed }) => [
              isSaving && styles.dim,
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
