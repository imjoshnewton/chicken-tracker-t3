import { useSignUp } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { AuthField, AuthFrame, AuthLink } from "../../components/auth/AuthFrame";
import {
  ProviderButtons,
  useAuthFlowGuard,
  useProviderSignIn,
  useSessionSteps,
} from "../../components/auth/ProviderButtons";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { useIsWide } from "../../hooks/useIsWide";
import { AUTH_MESSAGES, clerkErrorField, clerkErrorMessage, isEmail } from "../../lib/signIn";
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

  const disabled = busy !== null;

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
        <PrimaryButton label="Verify" onPress={onVerify} disabled={disabled} loading={busy === "email"} />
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
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 6 },
});
