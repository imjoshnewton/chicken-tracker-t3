import { useAuth, useSignIn } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { AuthField, AuthFrame, AuthLink } from "../../components/auth/AuthFrame";
import {
  ProviderButtons,
  useAuthFlowGuard,
  useProviderSignIn,
  useSessionSteps,
} from "../../components/auth/ProviderButtons";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { pressedStyle } from "../../components/ui/pressed";
import { useIsWide } from "../../hooks/useIsWide";
import { DELETED_NOTICE_TEXT } from "../../lib/accountDeleted";
import { deletedMark, useDeletedMark } from "../../lib/deletedMarkStore";
import { PRIVACY_POLICY_URL } from "../../lib/settings";
import { AUTH_MESSAGES, clerkErrorMessage, isEmail } from "../../lib/signIn";
import { useTheme } from "../../providers/ThemeProvider";

export default function SignInScreen() {
  const { colors, type } = useTheme();
  const wide = useIsWide();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { signIn, isLoaded } = useSignIn();
  const { guard, busy } = useAuthFlowGuard();
  const steps = useSessionSteps();
  const { onApple, onGoogle } = useProviderSignIn(guard, steps);
  const { notice } = useDeletedMark();

  const [stage, setStage] = useState<"email" | "password">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  // "OK" hides the notice; the mark itself is cleared only once Clerk reports signed out.
  useEffect(() => {
    if (dismissed && notice && !isSignedIn) void deletedMark.clear().catch(() => {});
  }, [dismissed, notice, isSignedIn]);

  const disabled = busy !== null;

  const onContinue = () => {
    if (disabled) return;
    if (!isEmail(email)) {
      setEmailError(AUTH_MESSAGES.email);
      emailRef.current?.focus();
      return;
    }
    setEmailError(null);
    setPasswordError(null);
    setStage("password");
  };

  const onSignIn = () => {
    if (!password) {
      setPasswordError(AUTH_MESSAGES.password);
      passwordRef.current?.focus();
      return;
    }
    void guard
      .run("email", async () => {
        setPasswordError(null);
        await steps.prepare();
        try {
          if (!isLoaded) throw new Error("Clerk isn't ready");
          const result = await signIn.create({ identifier: email.trim(), password });
          if (result.status !== "complete" || !result.createdSessionId) {
            setPasswordError(AUTH_MESSAGES.signIn);
            passwordRef.current?.focus();
            return;
          }
          await steps.activate(result.createdSessionId);
          steps.navigate();
        } catch (e) {
          setPasswordError(clerkErrorMessage(e, AUTH_MESSAGES.signIn));
          passwordRef.current?.focus();
        }
      })
      .catch(() => setPasswordError(AUTH_MESSAGES.signIn));
  };

  return (
    <AuthFrame title={wide ? "Sign in" : undefined}>
      {notice && !dismissed ? (
        <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: colors.surfaceMuted }]}>
          <Text style={[type.body, styles.noticeText, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
            {DELETED_NOTICE_TEXT[notice]}
          </Text>
          <View style={styles.noticeAction}>
            <AuthLink label="OK" role="button" accessibilityLabel="Dismiss" onPress={() => setDismissed(true)} />
          </View>
        </View>
      ) : null}

      <ProviderButtons busy={busy} onApple={onApple} onGoogle={onGoogle} />

      {stage === "email" ? (
        <>
          <AuthField
            label="Email address"
            inputRef={emailRef}
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (emailError) setEmailError(null);
            }}
            error={emailError}
            editable={!disabled}
            textContentType="emailAddress"
            autoComplete="email"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onSubmitEditing={onContinue}
          />
          <PrimaryButton label="Continue with email" onPress={onContinue} disabled={disabled} />
        </>
      ) : (
        <>
          <View style={styles.emailRow}>
            <Text
              style={[type.body, styles.emailText, { color: colors.text }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {email.trim()}
            </Text>
            <AuthLink
              label="Change"
              role="button"
              accessibilityLabel="Change email address"
              disabled={disabled}
              onPress={() => {
                setPasswordError(null);
                setStage("email");
              }}
            />
          </View>
          <AuthField
            label="Password"
            inputRef={passwordRef}
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              if (passwordError) setPasswordError(null);
            }}
            error={passwordError}
            editable={!disabled}
            secureTextEntry
            textContentType="password"
            autoComplete="current-password"
            autoCapitalize="none"
            autoFocus
            returnKeyType="go"
            onSubmitEditing={onSignIn}
          />
          <PrimaryButton label="Sign in" onPress={onSignIn} disabled={disabled} loading={busy === "email"} />
        </>
      )}

      <View style={styles.footer}>
        <Text style={[type.body, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          New to FlockNerd?
        </Text>
        <AuthLink label="Create an account" disabled={disabled} onPress={() => router.push("/(auth)/sign-up")} />
      </View>

      {PRIVACY_POLICY_URL ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
          onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL as string).catch(() => {})}
          style={({ pressed }) => [styles.legal, pressed && pressedStyle.pressed]}
        >
          <Text style={[type.meta, styles.legalText, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
            By continuing you agree to the <Text style={{ color: colors.primary }}>Privacy Policy</Text>.
          </Text>
        </Pressable>
      ) : null}
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  notice: { borderRadius: 20, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  noticeText: { fontSize: 15, lineHeight: 21 },
  noticeAction: { alignItems: "flex-end" },
  emailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  emailText: { flexShrink: 1, fontSize: 16 },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 6 },
  legal: { minHeight: 44, justifyContent: "center" },
  legalText: { lineHeight: 17, textAlign: "center" },
});
