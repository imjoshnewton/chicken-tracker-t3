import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import React from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { flockTypeOptions } from "@flocknerd/shared";

import { FlockPhoto } from "../../../../components/flock/FlockPhoto";
import { Chip, PrimaryButton, PushedHeader, ScreenColumn, StateCard } from "../../../../components/ui";
import { displayableImage } from "../../../../lib/flock";
import {
  flockEditSubmission,
  ZIP_ERROR,
  ZIP_UNKNOWN_HINT,
  zipLookupState,
  zipUnplaced,
} from "../../../../lib/flockEdit";
import { refreshAfterFlockChange } from "../../../../lib/refresh";
import { showErrorToast } from "../../../../lib/toast";
import { trpc } from "../../../../lib/trpc";
import { useCurrentFlock } from "../../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../../providers/ThemeProvider";

function isNotFound(error: { data?: { code?: string } | null } | null | undefined): boolean {
  return error?.data?.code === "NOT_FOUND";
}

export default function FlockEditScreen() {
  const { colors, type, radius } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const { top, bottom } = useSafeAreaInsets();
  const { beginSave } = useCurrentFlock();
  const utils = trpc.useUtils();
  const params = useLocalSearchParams<{ flockId: string }>();
  const flockId = typeof params.flockId === "string" ? params.flockId : "";
  const enabled = flockId !== "";

  const flockQuery = trpc.flocks.getFlock.useQuery(
    { flockId },
    { enabled, retry: (count, error) => !isNotFound(error) && count < 2 },
  );
  const flock = flockQuery.data;

  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [flockType, setFlockType] = React.useState("chickens");
  // The form fills once, from the first load; later refetches don't overwrite what the user typed.
  const [initialized, setInitialized] = React.useState(false);
  if (flock && !initialized) {
    setInitialized(true);
    setName(flock.name);
    setDescription(flock.description ?? "");
    setFlockType(flock.type || "chickens");
  }

  // The stored ZIP arrives with its own query; it fills the field once, unless the user has typed there first.
  const locationQuery = trpc.flocks.getFlockLocation.useQuery({ flockId }, { enabled });
  const storedZip = locationQuery.data?.zip;
  const [zip, setZip] = React.useState("");
  const [zipTouched, setZipTouched] = React.useState(false);
  const [zipError, setZipError] = React.useState(false);
  if (storedZip !== undefined && !zipTouched) {
    setZipTouched(true);
    setZip(storedZip);
  }
  const zipState = zipLookupState({ storedZip, isError: locationQuery.isError, touched: zipTouched });

  // One request at a time. Each save owns a token; only the save that still holds it clears it.
  const inFlight = React.useRef<object | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const updateFlock = trpc.flocks.updateFlock.useMutation();

  // Android back is swallowed while a save is in flight.
  React.useEffect(() => {
    if (!busy) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [busy]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/(tabs)");
  };

  const handleSave = async () => {
    // Saving while the stored ZIP is still loading would clear it; if its lookup failed, the save leaves it alone.
    if (inFlight.current || !flock || !name.trim() || zipState === "loading") return;
    // Captured at tap: the flock and the values sent, its stored photo URL included (never cleared here).
    const targetFlockId = flockId;
    const submission = flockEditSubmission(
      { name, description, type: flockType, zip },
      { id: targetFlockId, imageUrl: flock.imageUrl ?? null },
      zipState === "failed",
    );
    if (!submission.ok) {
      setZipError(true);
      return;
    }
    const payload = submission.input;
    const token = {};
    inFlight.current = token;
    setBusy(true);
    const release = beginSave();
    let ok = false;
    try {
      try {
        await updateFlock.mutateAsync(payload);
        ok = true;
      } catch {
        showErrorToast("Couldn't save. Try again.");
        return;
      }
      await refreshAfterFlockChange(utils, targetFlockId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Back is held while saving; only pop this screen if it is still the one showing.
      if (navigation.isFocused()) goBack();
    } finally {
      if (inFlight.current === token) {
        inFlight.current = null;
        setBusy(false);
      }
      release(ok ? "ok" : "failed");
    }
  };

  const onRefresh = async () => {
    if (!enabled) return;
    setRefreshing(true);
    try {
      await Promise.all([flockQuery.refetch(), locationQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  let body: React.ReactNode;
  if (!enabled || isNotFound(flockQuery.error)) {
    body = <StateCard message="This flock isn't available" actionLabel="Go back" onAction={goBack} />;
  } else if (!flock) {
    body =
      flockQuery.isError && !flockQuery.isFetching ? (
        <StateCard message="Couldn't load this flock." actionLabel="Try again" onAction={() => void Promise.all([flockQuery.refetch(), locationQuery.refetch()])} />
      ) : (
        <StateCard message="Loading flock" loading />
      );
  } else {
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
      <Text style={[type.label, styles.label, { color: colors.textAccent }]}>{text}</Text>
    );
    body = (
      <>
        <FlockPhoto uri={displayableImage(flock.imageUrl)} name={flock.name} />
        <View>
          {fieldLabel("Name")}
          <TextInput
            style={inputStyle}
            value={name}
            onChangeText={setName}
            editable={!busy}
            placeholder="Flock name"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Flock name"
          />
        </View>
        <View>
          {fieldLabel("Description")}
          <TextInput
            style={[inputStyle, styles.textArea]}
            multiline
            numberOfLines={3}
            value={description}
            onChangeText={setDescription}
            editable={!busy}
            placeholder="Describe your flock"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Flock description"
          />
        </View>
        <View>
          {fieldLabel("Type")}
          <View style={styles.chips}>
            {flockTypeOptions.map((t) => (
              <Chip
                key={t.value}
                label={t.label}
                selected={flockType === t.value}
                disabled={busy}
                onPress={() => setFlockType(t.value)}
              />
            ))}
          </View>
        </View>
        <View>
          {fieldLabel("ZIP code")}
          <TextInput
            style={[inputStyle, zipError ? { borderColor: colors.warmText } : null]}
            value={zip}
            onChangeText={(t) => {
              setZipTouched(true);
              setZipError(false);
              setZip(t);
            }}
            editable={!busy}
            keyboardType="number-pad"
            textContentType="postalCode"
            autoComplete="postal-code"
            maxLength={10}
            accessibilityLabel="ZIP code"
          />
          {zipError ? (
            <Text style={[type.body, styles.zipNote, { color: colors.warmText }]} accessibilityRole="alert">
              {ZIP_ERROR}
            </Text>
          ) : zipUnplaced(zip) ? (
            <Text style={[type.body, styles.zipNote, { color: colors.textMuted }]}>{ZIP_UNKNOWN_HINT}</Text>
          ) : null}
        </View>
        <View style={styles.save}>
          <PrimaryButton
            label="Save"
            onPress={() => void handleSave()}
            disabled={!name.trim() || zipState === "loading"}
            loading={busy}
          />
        </View>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {/* No swipe back while a save is in flight: the screen leaves only after the server confirms. */}
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: bottom + 24 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          <ScreenColumn style={[styles.column, { paddingTop: 24 + top }]} wideMaxWidth={640}>
            <PushedHeader title="Edit flock" onBack={busy ? () => {} : goBack} />
            {body}
          </ScreenColumn>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  label: { marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 13 },
  textArea: { height: 96, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  zipNote: { fontSize: 13, marginTop: 6 },
  save: { marginTop: 12 },
});
