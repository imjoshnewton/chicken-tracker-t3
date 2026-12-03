import { useAuth, useUser } from "@clerk/clerk-expo";
import { DELETE_ACCOUNT_CONFIRMATION, DELETE_ACCOUNT_ITEMS, deleteConfirmationMatches } from "@flocknerd/shared";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "burnt";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useHoldGate } from "../../components/shell/OnboardingGate";
import { PushedHeader, ScreenColumn } from "../../components/ui";
import { pressedStyle } from "../../components/ui/pressed";
import { fontFamily } from "../../constants/theme";
import { finishDeletedAccount } from "../../lib/accountDeleted";
import {
  APPLE_NEEDED_MESSAGE,
  appleCodeFor,
  createDeleteAccountFlow,
  deleteAccountError,
  hasAppleSignIn,
} from "../../lib/deleteAccount";
import { deletedMark } from "../../lib/deletedMarkStore";
import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useChoreCompletions } from "../../providers/ChoreCompletionsProvider";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useTheme } from "../../providers/ThemeProvider";

const DELETED_TOAST = "Your account was deleted.";
const WAITING_TEXT = "Waiting for your last changes to save…";

/** Optional feedback after the account is gone: each part's failure is swallowed on its own. */
function notifyDeleted() {
  try {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } catch {
    // Haptics are optional.
  }
  try {
    toast({ title: DELETED_TOAST, preset: "done", haptic: "none" });
  } catch {
    // The toast is optional; Sign in shows the notice.
  }
}

export default function DeleteAccountScreen() {
  const { colors, type, radius } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useUser();
  const { signOut } = useAuth();
  const { isSaving } = useCurrentFlock();
  const chores = useChoreCompletions();
  const deleteAccount = trpc.auth.deleteAccount.useMutation();
  const resumeDeletion = trpc.auth.resumeAccountDeletion.useMutation();

  const [text, setText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [unfinished, setUnfinished] = useState(false);

  // An inline message is announced by its effect below; a toast-only one is announced here.
  const report = (e: unknown, serverDeleted: boolean) => {
    const { toast: message, inline } = deleteAccountError(e, { serverDeleted });
    showErrorToast(message);
    if (inline) setInlineError(inline);
    else AccessibilityInfo.announceForAccessibility(message);
  };

  const appleLinked = hasAppleSignIn((user?.externalAccounts ?? []).map((a) => a.provider));
  const pending = isSaving() || Object.keys(chores.states).length > 0;

  // The flow lives as long as the screen; it reads the latest hooks through a ref.
  const deps = useRef({ appleLinked, isSaving, chores, deleteAccount, resumeDeletion, queryClient, signOut, router });
  deps.current = { appleLinked, isSaving, chores, deleteAccount, resumeDeletion, queryClient, signOut, router };
  // Read when the request starts: Clerk's user goes once the account does.
  const linkedAtRequest = useRef(false);

  const [flow] = useState(() =>
    createDeleteAccountFlow({
      busy: () =>
        deps.current.isSaving() || Object.keys(deps.current.chores.states).length > 0,
      appleCode: () => {
        linkedAtRequest.current = deps.current.appleLinked;
        return appleCodeFor({
          appleLinked: linkedAtRequest.current,
          platform: Platform.OS,
          available: () => AppleAuthentication.isAvailableAsync(),
          signIn: () => AppleAuthentication.signInAsync({ requestedScopes: [] }),
        });
      },
      send: (code) =>
        deps.current.deleteAccount.mutateAsync({
          confirm: DELETE_ACCOUNT_CONFIRMATION,
          appleAuthorizationCode: code,
        }),
      // After a server failure past the tombstone: finish that deletion, no new Apple code.
      resume: () => deps.current.resumeDeletion.mutateAsync(),
      // The deleted mark is set first; if that fails this rejects and nothing navigates.
      finish: (r) =>
        finishDeletedAccount(
          { revocation: r.revocation, appleLinked: linkedAtRequest.current },
          {
            mark: (n) => deletedMark.mark(n),
            clearQueries: () => deps.current.queryClient.clear(),
            signOut: () => deps.current.signOut(),
            toSignIn: () => deps.current.router.replace("/(auth)/sign-in"),
            notify: notifyDeleted,
          },
        ),
      onError: (e) => report(e, false),
      // The account is gone; the next press only finishes on this phone with the server's kept answer.
      onUnfinished: (e) => {
        setUnfinished(true);
        report(e, true);
      },
      setDeleting: (b) => {
        if (b) setInlineError(null);
        setDeleting(b);
      },
    }),
  );

  // Pending chore completions are sent now rather than waiting for their timers.
  useEffect(() => {
    deps.current.chores.controller.flush();
  }, []);

  useEffect(() => {
    if (pending) AccessibilityInfo.announceForAccessibility(WAITING_TEXT);
  }, [pending]);

  useEffect(() => {
    if (inlineError) AccessibilityInfo.announceForAccessibility(inlineError);
  }, [inlineError]);

  // The screen can't be left while deleting, or once the account is gone (only finishing signs out).
  const locked = deleting || unfinished;
  // The gate leaves this screen up while it's locked, even once requests start failing as deleted.
  useHoldGate(locked);
  useEffect(() => {
    if (!locked) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [locked]);

  const matches = deleteConfirmationMatches(text);
  // After the server deleted the account, finishing on the phone needs neither the text nor idle saves.
  const disabled = deleting || (!unfinished && (!matches || pending));
  const buttonLabel = unfinished ? "Finish signing out" : "Delete account";

  const onDelete = async () => {
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    } catch {
      // Haptics are optional.
    }
    const outcome = await flow.request(text);
    if (outcome === "cancelled") setInlineError(APPLE_NEEDED_MESSAGE);
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/settings");
  };

  const bodyText = [type.body, styles.body, { color: colors.text }];

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {/* No swipe back while locked: the screen leaves only when the deletion settles. */}
      <Stack.Screen options={{ gestureEnabled: !locked }} />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: bottom + 24 }} keyboardShouldPersistTaps="handled">
          <ScreenColumn style={[styles.column, { paddingTop: 24 + top }]} wideMaxWidth={640}>
            <PushedHeader title="Delete account" onBack={goBack} backDisabled={locked} />

            <Text style={bodyText} maxFontSizeMultiplier={1.4}>
              This permanently deletes your FlockNerd account and everything in it:
            </Text>
            <View style={styles.list} accessibilityRole="list">
              {DELETE_ACCOUNT_ITEMS.map((item) => (
                <View key={item} style={styles.item} accessible accessibilityLabel={item}>
                  <Text style={[bodyText, styles.bullet]} maxFontSizeMultiplier={1.4} importantForAccessibility="no">
                    {"•"}
                  </Text>
                  <Text style={[bodyText, styles.itemText]} maxFontSizeMultiplier={1.4}>
                    {item}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={[type.body, styles.body, styles.strong, { color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
              This can't be undone.
            </Text>
            {appleLinked ? (
              <Text style={[type.body, styles.body, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
                You'll confirm with Apple so FlockNerd can remove Sign in with Apple.
              </Text>
            ) : null}

            <View style={styles.field}>
              <Text
                style={[type.label, styles.label, { color: colors.textAccent }]}
                maxFontSizeMultiplier={1.4}
                importantForAccessibility="no"
              >
                Type DELETE to confirm
              </Text>
              <TextInput
                style={[
                  type.body,
                  styles.input,
                  {
                    fontSize: 16,
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radius.input,
                  },
                ]}
                value={text}
                onChangeText={setText}
                editable={!locked}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                returnKeyType="done"
                placeholder="DELETE"
                placeholderTextColor={colors.textMuted}
                maxFontSizeMultiplier={1.4}
                accessibilityLabel="Type DELETE to confirm"
              />
            </View>

            {pending ? (
              <Text
                style={[type.body, styles.body, { color: colors.textMuted }]}
                maxFontSizeMultiplier={1.4}
              >
                {WAITING_TEXT}
              </Text>
            ) : null}

            <Pressable
              onPress={() => void onDelete()}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={buttonLabel}
              accessibilityHint={unfinished || matches ? undefined : "Type DELETE above first"}
              accessibilityState={{ disabled, busy: deleting }}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.surface, borderColor: colors.warmText },
                disabled && !deleting && styles.dimmed,
                pressed && !disabled && pressedStyle.pressed,
              ]}
            >
              {deleting ? <ActivityIndicator size="small" color={colors.warmText} /> : null}
              <Text
                style={[styles.buttonText, { color: colors.warmText }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
              >
                {buttonLabel}
              </Text>
            </Pressable>

            {inlineError ? (
              <Text
                style={[type.body, styles.body, { color: colors.warmText }]}
                maxFontSizeMultiplier={1.4}
              >
                {inlineError}
              </Text>
            ) : null}
          </ScreenColumn>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  body: { lineHeight: 22 },
  strong: { fontFamily: fontFamily.bodySemi },
  list: { gap: 6, paddingLeft: 4 },
  item: { flexDirection: "row", gap: 8 },
  bullet: { width: 12 },
  itemText: { flex: 1 },
  field: { marginTop: 8 },
  label: { marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 13 },
  button: {
    minHeight: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  buttonText: { fontFamily: fontFamily.bodySemi, fontSize: 16 },
  dimmed: { opacity: 0.5 },
});
