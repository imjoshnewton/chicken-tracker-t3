import { useAuth, useSignIn, useSignInWithApple, useSignUp, useSSO } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { deletedMark } from "../../lib/deletedMarkStore";
import {
  AUTH_MESSAGES,
  completeSession,
  createAuthFlowGuard,
  flowResult,
  type AuthFlow,
  type AuthFlowGuard,
  type ProviderResult,
  type SessionDeps,
} from "../../lib/signIn";
import { showErrorToast } from "../../lib/toast";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "../ui/pressed";

WebBrowser.maybeCompleteAuthSession();

/** The screen's one auth-flow guard, plus its busy flow as React state for rendering. */
export function useAuthFlowGuard(): { guard: AuthFlowGuard; busy: AuthFlow | null } {
  const [busy, setBusy] = useState<AuthFlow | null>(null);
  const ref = useRef<AuthFlowGuard | null>(null);
  if (!ref.current) ref.current = createAuthFlowGuard(setBusy);
  return { guard: ref.current, busy };
}

/**
 * Shared steps every sign-in path takes inside its guarded flow:
 * `prepare` signs a deleted account's lingering session out first; `activate` clears the
 * deleted mark just before `setActive`; `navigate` goes to the app.
 */
export type SessionSteps = {
  prepare(): Promise<void>;
  activate(sessionId: string, set?: (p: { session: string }) => Promise<void>): Promise<void>;
  navigate(): void;
};

export function useSessionSteps(): SessionSteps {
  const { isSignedIn, signOut } = useAuth();
  const { setActive } = useSignIn();
  const router = useRouter();

  return useMemo(
    () => ({
      prepare: async () => {
        if (deletedMark.isMarked() && isSignedIn) {
          await signOut().catch(() => {});
        }
      },
      activate: async (sessionId: string, set?: (p: { session: string }) => Promise<void>) => {
        const apply = set ?? setActive;
        if (!apply) throw new Error("Clerk isn't ready");
        await deletedMark.clear();
        await apply({ session: sessionId });
      },
      navigate: () => router.replace("/(app)/(tabs)"),
    }),
    [isSignedIn, signOut, setActive, router],
  );
}

/**
 * Apple and Google handlers for Sign in and Sign up. Each runs its whole flow inside `guard.run`.
 * `steps` is the screen's `useSessionSteps()`.
 */
export function useProviderSignIn(guard: AuthFlowGuard, steps: SessionSteps) {
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const { startSSOFlow } = useSSO();
  const { signUp } = useSignUp();

  useEffect(() => {
    if (Platform.OS === "web") return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);

  const run = useCallback(
    (
      flow: "apple" | "google",
      failure: string,
      start: () => Promise<ProviderResult & { setActive?: (p: { session: string }) => Promise<void> }>,
    ) => {
      void guard
        .run(flow, async () => {
          await steps.prepare();
          // Clerk hands back the shared sign-up even on cancel; only a sign-up this flow creates counts.
          const signUpIdBefore = signUp?.id ?? null;
          let result;
          try {
            result = await start();
          } catch {
            showErrorToast(failure);
            return;
          }
          const deps: SessionDeps = {
            setActive: (id) => steps.activate(id, result.setActive),
            navigate: steps.navigate,
            toast: showErrorToast,
          };
          await completeSession(flowResult(result, signUpIdBefore), deps, failure);
        })
        .catch(() => showErrorToast(failure));
    },
    [guard, steps, signUp],
  );

  const onApple = useCallback(
    () => run("apple", AUTH_MESSAGES.apple, () => startAppleAuthenticationFlow()),
    [run, startAppleAuthenticationFlow],
  );
  const onGoogle = useCallback(
    () =>
      run("google", AUTH_MESSAGES.google, () =>
        startSSOFlow({ strategy: "oauth_google", redirectUrl: "com.flocknerd.app://callback" }),
      ),
    [run, startSSOFlow],
  );

  return { onApple, onGoogle };
}

type ProviderButtonsProps = {
  busy: AuthFlow | null;
  onApple: () => void;
  onGoogle: () => void;
};

/** Continue with Apple (native, iOS only), Continue with Google, and the "or use email" divider. */
export function ProviderButtons({ busy, onApple, onGoogle }: ProviderButtonsProps) {
  const { colors, type, scheme } = useTheme();
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let live = true;
    AppleAuthentication.isAvailableAsync()
      .then((ok) => {
        if (live) setAppleAvailable(ok);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const googleBusy = busy === "google";

  return (
    <View style={styles.group}>
      {Platform.OS === "ios" && appleAvailable ? (
        <View
          pointerEvents={busy ? "none" : "auto"}
          accessibilityState={{ disabled: !!busy, busy: busy === "apple" }}
          style={busy ? styles.inactive : undefined}
        >
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              scheme === "dark"
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={26}
            style={styles.apple}
            onPress={onApple}
          />
        </View>
      ) : null}

      <Pressable
        onPress={onGoogle}
        disabled={!!busy}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        accessibilityState={{ disabled: !!busy, busy: googleBusy }}
        style={({ pressed }) => [
          styles.google,
          { backgroundColor: colors.surface, borderColor: colors.border },
          busy && !googleBusy && styles.inactive,
          pressed && !busy && pressedStyle.pressed,
        ]}
      >
        {googleBusy ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <>
            <Ionicons name="logo-google" size={18} color={colors.text} accessible={false} />
            <Text
              style={[type.label, styles.googleLabel, { color: colors.text }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              Continue with Google
            </Text>
          </>
        )}
      </Pressable>

      <View style={styles.divider} accessibilityRole="text" accessibilityLabel="or use email">
        <View style={[styles.line, { backgroundColor: colors.divider }]} />
        <Text style={[type.body, { fontSize: 13, color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          or use email
        </Text>
        <View style={[styles.line, { backgroundColor: colors.divider }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  apple: { height: 52, width: "100%" },
  google: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 20,
  },
  googleLabel: { fontSize: 16 },
  inactive: { opacity: 0.5 },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 24 },
  line: { flex: 1, height: 1 },
});
