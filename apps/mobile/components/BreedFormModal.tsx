import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import React from "react";
import {
  AccessibilityInfo,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  BREED_FORM_MESSAGES,
  breedFormFrom,
  breedStoredRate,
  breedSubmission,
  editYearText,
  eggsPerYearLabel,
  type BreedFormState,
} from "@flocknerd/shared";
import { displayableImage, type BreedFormBreed, type FlockBreed } from "../lib/flock";
import {
  createPhotoSession,
  uploadBreedPhoto,
  type PhotoState,
  type PhotoUploadError,
} from "../lib/photoUpload";
import { refreshAfterBreedChange } from "../lib/refresh";
import { showErrorToast } from "../lib/toast";
import { trpc } from "../lib/trpc";
import { useCurrentFlock } from "../providers/CurrentFlockProvider";
import { useTheme } from "../providers/ThemeProvider";
import { PhotoPicker } from "./flock/PhotoPicker";
import { PrimaryButton } from "./ui";
import { pressedStyle } from "./ui/pressed";

interface BreedFormModalProps {
  visible: boolean;
  onClose: () => void;
  flockId: string;
  breed?: BreedFormBreed;
}

type FieldError = "breed" | "count" | "rate" | "long";

/** `breedSubmission` reads a `FlockBreed`; the form's breed is never a deleted one. */
function existingOf(breed: BreedFormBreed | undefined): FlockBreed | null {
  return breed ? { ...breed, deleted: false } : null;
}

const PHOTO_FAILURES: Record<PhotoUploadError["reason"] | "picker", string> = {
  type: "Use a JPEG, PNG, GIF or WebP photo.",
  size: "Choose a photo under 5 MB.",
  picker: "Couldn't open your photos. Try again.",
  request: "Couldn't upload the photo. Try again.",
  upload: "Couldn't upload the photo. Try again.",
};

export default function BreedFormModal({ visible, onClose, flockId, breed }: BreedFormModalProps) {
  const { colors, type, radius } = useTheme();
  const { beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const isEdit = !!breed;

  const existing = React.useMemo(() => existingOf(breed), [breed]);
  const [fields, setFields] = React.useState<BreedFormState>(() => breedFormFrom(existing ?? undefined));
  // The eggs-per-year text the form opened with, captured per presentation.
  const [initialYear, setInitialYear] = React.useState(() => fields.yearText);
  const [fieldError, setFieldError] = React.useState<FieldError | null>(null);
  // The form fills from the breed each time it opens, and keeps its values while it animates out.
  const [wasVisible, setWasVisible] = React.useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      const next = breedFormFrom(existing ?? undefined);
      setFields(next);
      setInitialYear(next.yearText);
      setFieldError(null);
    }
  }
  const set = (key: "name" | "breed" | "description" | "countText", clears: FieldError[] = []) =>
    (value: string) => {
      setFields((f) => ({ ...f, [key]: value }));
      setFieldError((e) => (e && clears.includes(e) ? null : e));
    };
  const breedRef = React.useRef<TextInput>(null);
  const countRef = React.useRef<TextInput>(null);
  const rateRef = React.useRef<TextInput>(null);

  // One request at a time. Each save owns a token; only the save that still holds it clears it.
  const inFlight = React.useRef<object | null>(null);
  const [busy, setBusy] = React.useState(false);

  const createBreed = trpc.breeds.createBreed.useMutation();
  const updateBreed = trpc.breeds.updateBreed.useMutation();
  const deleteBreed = trpc.breeds.deleteBreed.useMutation();
  const createPhotoUpload = trpc.breeds.createPhotoUpload.useMutation();
  const confirmPhotoUpload = trpc.breeds.confirmPhotoUpload.useMutation();

  // One photo session for the modal's life; its deps read the latest mutation through a ref.
  const requestUpload = React.useRef(createPhotoUpload.mutateAsync);
  requestUpload.current = createPhotoUpload.mutateAsync;
  const confirmUpload = React.useRef(confirmPhotoUpload.mutateAsync);
  confirmUpload.current = confirmPhotoUpload.mutateAsync;
  const [photo, setPhoto] = React.useState<PhotoState>({ busy: false, preview: null, uploaded: null });
  const [session] = React.useState(() =>
    createPhotoSession({
      pickImage: async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.7,
        });
        if (result.canceled) return null;
        const asset = result.assets[0];
        return asset ? { uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.fileSize } : null;
      },
      upload: (picked, target) =>
        uploadBreedPhoto(picked, target, {
          request: (input) => requestUpload.current(input),
          confirm: (input) => confirmUpload.current(input),
          read: async (uri) => {
            const blob = await fetch(uri).then((r) => r.blob());
            return { size: blob.size, body: blob };
          },
          put: (url, headers, body) => fetch(url, { method: "PUT", headers, body: body as Blob }),
        }),
      onChange: setPhoto,
      onFailed: (reason) => showErrorToast(PHOTO_FAILURES[reason]),
    }),
  );
  // A dismissal, a reopen or a new target makes any open picker or running upload stale.
  const breedId = breed?.id;
  React.useEffect(() => {
    session.invalidate();
  }, [session, visible, breedId, flockId]);
  React.useEffect(() => () => session.invalidate(), [session]);

  const label = breed ? (breed.name && breed.name.trim() !== "" ? breed.name.trim() : breed.breed) : "";

  /**
   * Sends the request with the current flock locked. The form stays open until the server confirms; then it
   * closes (success haptic) and the flock's breed reads refresh before the lock is released. On error it keeps
   * everything the user typed.
   */
  const run = async (targetFlockId: string, request: () => Promise<unknown>, failure: string) => {
    if (inFlight.current) return;
    const token = {};
    inFlight.current = token;
    setBusy(true);
    const release = beginSave();
    let ok = false;
    const settle = () => {
      if (inFlight.current === token) {
        inFlight.current = null;
        setBusy(false);
      }
    };
    try {
      try {
        await request();
        ok = true;
      } catch {
        showErrorToast(failure);
        return;
      }
      settle();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
      await refreshAfterBreedChange(utils, targetFlockId);
    } finally {
      settle();
      release(ok ? "ok" : "failed");
    }
  };

  const handleSave = () => {
    if (inFlight.current || session.busy()) return;
    // Captured at tap: the flock, the breed and the values sent.
    const targetFlockId = flockId;
    const result = breedSubmission(fields, existing, targetFlockId, session.uploaded());
    if (!result.ok) {
      setFieldError(result.error);
      AccessibilityInfo.announceForAccessibility(BREED_FORM_MESSAGES[result.error]);
      const target = result.error === "long" ? "breed" : result.error;
      (target === "breed" ? breedRef : target === "count" ? countRef : rateRef).current?.focus();
      return;
    }
    setFieldError(null);
    const input = result.input;
    void run(
      targetFlockId,
      () => ("id" in input ? updateBreed.mutateAsync(input) : createBreed.mutateAsync(input)),
      "Couldn't save. Try again.",
    );
  };

  const handleDelete = () => {
    if (!breed || inFlight.current) return;
    const targetFlockId = flockId;
    const id = breed.id;
    Alert.alert("Delete Breed", `Delete ${label}? Past egg logs keep its name.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void run(targetFlockId, () => deleteBreed.mutateAsync({ id }), "Couldn't delete. Try again.");
        },
      },
    ]);
  };

  const close = () => {
    if (!inFlight.current) onClose();
  };

  const storedRate = breedStoredRate(fields, existing);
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
  const fieldLabel = (text: string) => (
    <Text style={[type.label, styles.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
      {text}
    </Text>
  );
  const errorUnder = (key: FieldError) =>
    fieldError === key ? (
      <Text
        style={[type.body, styles.fieldNote, { color: colors.warmText }]}
        maxFontSizeMultiplier={1.4}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
      >
        {BREED_FORM_MESSAGES[key]}
      </Text>
    ) : null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: colors.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={[styles.header, { borderBottomColor: colors.divider }]}>
          <Pressable
            onPress={close}
            disabled={busy}
            accessibilityLabel="Cancel"
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [styles.headerButton, pressed && pressedStyle.pressed, busy && styles.dim]}
          >
            <Text style={[type.body, { fontSize: 16, color: colors.textMuted }]}>Cancel</Text>
          </Pressable>
          <Text style={[type.section, { color: colors.primary }]} accessibilityRole="header">
            {isEdit ? "Edit breed" : "Add breed"}
          </Text>
          <View style={styles.headerButton} />
        </View>

        <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <PhotoPicker
            uri={photo.preview ?? displayableImage(breed?.imageUrl)}
            label={label}
            busy={photo.busy}
            disabled={busy}
            onPick={() => void session.choose({ flockId, breedId: breed?.id })}
          />

          {fieldLabel("Name (optional)")}
          <TextInput
            style={inputStyle}
            placeholder="e.g. Henrietta"
            value={fields.name}
            onChangeText={set("name", ["long"])}
            editable={!busy}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Breed name"
          />

          {fieldLabel("Breed")}
          <TextInput
            style={inputStyle}
            placeholder="e.g. Rhode Island Red"
            ref={breedRef}
            value={fields.breed}
            onChangeText={set("breed", ["breed", "long"])}
            editable={!busy}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Breed type"
          />
          {errorUnder("breed")}
          {errorUnder("long")}

          {fieldLabel("Description (optional)")}
          <TextInput
            style={[inputStyle, styles.textArea]}
            multiline
            numberOfLines={2}
            placeholder="Notes about this breed"
            value={fields.description}
            onChangeText={set("description", ["long"])}
            editable={!busy}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Description"
          />

          {fieldLabel("Hens")}
          <TextInput
            ref={countRef}
            style={[inputStyle, styles.number]}
            keyboardType="number-pad"
            placeholder="0"
            value={fields.countText}
            onChangeText={set("countText", ["count"])}
            editable={!busy}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Hens"
          />
          {errorUnder("count")}

          {fieldLabel("Typical eggs per year")}
          <TextInput
            ref={rateRef}
            style={[inputStyle, styles.number]}
            keyboardType="numbers-and-punctuation"
            placeholder="e.g. 250–300"
            value={fields.yearText}
            onChangeText={(text) => {
              setFields((f) => editYearText(f, text, initialYear));
              setFieldError((e) => (e === "rate" ? null : e));
            }}
            editable={!busy}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Typical eggs per year"
            accessibilityHint="A number or a range"
          />
          <Text style={[type.meta, styles.fieldNote, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            A number or a range
          </Text>
          {existing && storedRate !== null ? (
            <Text style={[type.meta, styles.fieldNote, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
              {`Stored as ${eggsPerYearLabel(storedRate)}`}
            </Text>
          ) : null}
          {errorUnder("rate")}

          <View style={styles.actions}>
            <PrimaryButton
              label={isEdit ? "Save breed" : "Add breed"}
              onPress={handleSave}
              disabled={photo.busy}
              loading={busy}
            />
            {isEdit ? (
              <Pressable
                onPress={handleDelete}
                disabled={busy}
                accessibilityLabel="Delete breed"
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                style={({ pressed }) => [styles.deleteButton, pressed && pressedStyle.pressed, busy && styles.dim]}
              >
                <Text style={[type.label, { fontSize: 16, color: colors.warmText }]}>Delete breed</Text>
              </Pressable>
            ) : null}
          </View>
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
  dim: { opacity: 0.4 },
  body: { padding: 20, paddingBottom: 40 },
  label: { marginBottom: 6, marginTop: 16 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 13 },
  textArea: { height: 72, textAlignVertical: "top" },
  number: { fontVariant: ["tabular-nums"] },
  fieldNote: { marginTop: 6 },
  actions: { marginTop: 28, gap: 8 },
  deleteButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
