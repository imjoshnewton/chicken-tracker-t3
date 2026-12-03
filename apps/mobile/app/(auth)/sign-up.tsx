import { useSignUp } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, TextInput, View } from "react-native";

import { AuthField, AuthFrame, AuthLink } from "../../components/auth/AuthFrame";
import {
  ProviderButtons,
  useAuthFlowGuard,
  useProviderSignIn,
  useSessionSteps,
} from "../../components/auth/ProviderButtons";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { useIsWide } from "../../hooks/useIsWide";
import {
  AUTH_MESSAGES,
  CODE_STEP_COPY,
  clerkErrorField,
  clerkErrorMessage,
  isEmail,
  resendButton,
  resendSecondsLeft,
} from "../../lib/signIn";
import { showSuccessToast } from "../../lib/toast";
import { useTheme } from "../../providers/ThemeProvider";

const SIGN_UP_FAILED = "Couldn't create your account. Try again.";
const ENTER_CODE = "Enter the code from your email.";

export default function SignUpScreen() {
  const { colors, type } = useTheme();
  const wide = useIsWide();
  const router = useRouter();
  const { signUp, isLoaded } = useSignUp();
  const { guard, busy } = useAuthFlowGuard();
  const steps = useSessionSteps();
  const { onApple, onGoogle } = useProviderSignIn(guard, steps);

  const [stage, setStage] = useState<"details" | "code">("details");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const codeRef = useRef<TextInput>(null);
  // When the last code was sent, and a clock that ticks only while the resend cooldown runs.
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [resending, setResending] = useState(false);

  const disabled = busy !== null;
  const secondsLeft = stage === "code" ? resendSecondsLeft(sentAt, now) : 0;
  const resend = resendButton(secondsLeft);

  const ticking = secondsLeft > 0;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);

  const onCreate = () => {
    if (!isEmail(email)) {
      setEmailError(AUTH_MESSAGES.email);
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setPasswordError(AUTH_MESSAGES.password);
      passwordRef.current?.focus();
      return;
    }
    void guard
      .run("email", async () => {
        setEmailError(null);
        setPasswordError(null);
        await steps.prepare();
        try {
          if (!isLoaded) throw new Error("Clerk isn't ready");
          await signUp.create({ emailAddress: email.trim(), password });
          await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
          setCodeError(null);
          const sent = Date.now();
          setSentAt(sent);
          setNow(sent);
          setStage("code");
        } catch (e) {
          if (clerkErrorField(e) === "email_address") {
            setEmailError(clerkErrorMessage(e, SIGN_UP_FAILED));
            emailRef.current?.focus();
          } else {
            setPasswordError(clerkErrorMessage(e, SIGN_UP_FAILED));
            passwordRef.current?.focus();
          }
        }
      })
      .catch(() => setPasswordError(SIGN_UP_FAILED));
  };

  const onVerify = () => {
    if (!code.trim()) {
      setCodeError(ENTER_CODE);
      codeRef.current?.focus();
      return;
    }
    void guard
      .run("email", async () => {
        setCodeError(null);
        try {
          if (!isLoaded) throw new Error("Clerk isn't ready");
          const result = await signUp.attemptEmailAddressVerification({ code: code.trim() });
          if (result.status !== "complete" || !result.createdSessionId) throw new Error(result.status ?? "incomplete");
          await steps.activate(result.createdSessionId);
          steps.navigate();
        } catch {
          setCodeError(AUTH_MESSAGES.code);
          codeRef.current?.focus();
        }
      })
      .catch(() => setCodeError(AUTH_MESSAGES.code));
  };

  const onResend = () => {
    if (resend.disabled) return;
    void guard
      .run("email", async () => {
        setResending(true);
        setCodeError(null);
        try {
          if (!isLoaded) throw new Error("Clerk isn't ready");
          await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
          const sent = Date.now();
          setSentAt(sent);
          setNow(sent);
          showSuccessToast(CODE_STEP_COPY.resent);
          AccessibilityInfo.announceForAccessibility(CODE_STEP_COPY.resent);
        } catch (e) {
          setCodeError(clerkErrorMessage(e, CODE_STEP_COPY.resendFailed));
          codeRef.current?.focus();
        } finally {
          setResending(false);
        }
      })
      .catch(() => setCodeError(CODE_STEP_COPY.resendFailed));
  };

  // Back to the details with the email and password kept; Create account starts a new sign-up.
  const onChangeEmail = () => {
    setCode("");
    setCodeError(null);
    setSentAt(null);
    setStage("details");
    requestAnimationFrame(() => emailRef.current?.focus());
  };

  const footer = (
    <View style={styles.footer}>
      <Text style={[type.body, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
        Already have an account?
      </Text>
      <AuthLink label="Sign in" disabled={disabled} onPress={() => router.replace("/(auth)/sign-in")} />
    </View>
  );

  if (stage === "code") {
    return (
      <AuthFrame title="Check your email">
        <Text style={[type.body, { color: colors.text }]} maxFontSizeMultiplier={1.4}>
          We sent a code to {email.trim()}.
        </Text>
        <AuthField
          label="Verification code"
          inputRef={codeRef}
          value={code}
          onChangeText={(t) => {
            setCode(t);
            if (codeError) setCodeError(null);
          }}
          error={codeError}
          editable={!disabled}
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          keyboardType="number-pad"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={onVerify}
        />
        <PrimaryButton
          label="Verify"
          onPress={onVerify}
          disabled={disabled}
          loading={busy === "email" && !resending}
        />
        <View style={styles.codeActions}>
          <AuthLink
            label={resend.label}
            role="button"
            accessibilityLabel={resend.accessibilityLabel}
            disabled={disabled || resend.disabled}
            onPress={onResend}
          />
          <AuthLink
            label={CODE_STEP_COPY.changeEmail}
            role="button"
            accessibilityLabel={CODE_STEP_COPY.changeEmailLabel}
            disabled={disabled}
            onPress={onChangeEmail}
          />
        </View>
        {footer}
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title={wide ? "Create account" : undefined}>
      <ProviderButtons busy={busy} onApple={onApple} onGoogle={onGoogle} />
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
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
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
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={onCreate}
      />
      <PrimaryButton label="Create account" onPress={onCreate} disabled={disabled} loading={busy === "email"} />
      {footer}
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  codeActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16 },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 6 },
});
