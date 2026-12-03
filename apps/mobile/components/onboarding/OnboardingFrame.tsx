import { onboardingProgress } from "@flocknerd/shared";
import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  findNodeHandle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useIsWide } from "../../hooks/useIsWide";
import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "../ui/IconButton";
import { PrimaryButton } from "../ui/PrimaryButton";
import { pressedStyle } from "../ui/pressed";
import { ProgressBar } from "./ProgressBar";

export type OnboardingFrameHandle = { focusTitle(): void };

type OnboardingFrameProps = {
  step: number;
  title: string;
  explanation: string;
  footnote: string | null;
  continueLabel: string;
  onBack: () => void;
  onSignOut: () => void;
  onContinue: () => void;
  busy?: boolean;
  /** Back is refused even when nothing is in flight (the last step once `finish` has landed). */
  backDisabled?: boolean;
  error?: string | null;
  totals?: ReactNode;
  children?: ReactNode;
};

/**
 * One onboarding screen (Onboarding.html, wide/Onboarding.html): Back (or Sign out on step 1), the progress bar,
 * the title and explanation, the step's content and totals, and a footer with the error, Continue and a footnote.
 */
export const OnboardingFrame = forwardRef<OnboardingFrameHandle, OnboardingFrameProps>(function OnboardingFrame(
  {
    step,
    title,
    explanation,
    footnote,
    continueLabel,
    onBack,
    onSignOut,
    onContinue,
    busy = false,
    backDisabled = false,
    error,
    totals,
    children,
  },
  ref,
) {
  const { colors, type } = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const titleRef = useRef<Text>(null);
  const progress = onboardingProgress(step);

  useImperativeHandle(
    ref,
    () => ({
      focusTitle() {
        const node = findNodeHandle(titleRef.current);
        if (node) AccessibilityInfo.setAccessibilityFocus(node);
      },
    }),
    [],
  );

  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  const leading =
    progress.step === 1 ? (
      <Pressable
        onPress={onSignOut}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        accessibilityState={{ disabled: busy }}
        hitSlop={4}
        style={({ pressed }) => [styles.textButton, busy && styles.disabled, pressed && !busy && pressedStyle.pressed]}
      >
        <Text style={[type.label, styles.textButtonLabel, { color: colors.primary }]} maxFontSizeMultiplier={1.3}>
          Sign out
        </Text>
      </Pressable>
    ) : (
      <IconButton
        icon="back"
        onPress={onBack}
        accessibilityLabel="Back"
        disabled={busy || backDisabled}
        iconStrokeWidth={2.5}
      />
    );

  const progressRow = (
    <View style={[styles.progressRow, { gap: wide ? 16 : 12 }]}>
      {leading}
      <ProgressBar step={progress.step} />
      <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.3}>
        {progress.label}
      </Text>
    </View>
  );

  const heading = (
    <View style={wide ? styles.headingWide : styles.heading}>
      <Text
        ref={titleRef}
        accessibilityRole="header"
        style={[type.wideTitle, wide ? styles.titleWide : styles.title, { color: colors.primary }]}
        maxFontSizeMultiplier={1.3}
      >
        {title}
      </Text>
      <Text
        style={[type.body, wide ? styles.explanationWide : styles.explanation, { color: colors.textAccent }]}
        maxFontSizeMultiplier={1.4}
      >
        {explanation}
      </Text>
    </View>
  );

  const errorText = error ? (
    <Text
      style={[type.body, { color: colors.warmText }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      maxFontSizeMultiplier={1.4}
    >
      {error}
    </Text>
  ) : null;

  const footnoteText = footnote ? (
    <Text
      style={[type.body, styles.footnote, { color: colors.textMuted }, !wide && styles.centred]}
      maxFontSizeMultiplier={1.4}
    >
      {footnote}
    </Text>
  ) : null;

  const continueButton = <PrimaryButton label={continueLabel} onPress={onContinue} loading={busy} />;

  if (wide) {
    return (
      <KeyboardAvoidingView
        style={[styles.fill, { backgroundColor: colors.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.wideScroll, { paddingTop: insets.top + 40 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.wideColumn}>
            {progressRow}
            <View style={styles.wideBody}>
              <View style={styles.wideLeft}>
                {heading}
                {totals}
              </View>
              <View style={styles.wideRight}>{children}</View>
            </View>
          </View>
        </ScrollView>
        <View style={[styles.wideFooterOuter, { paddingBottom: insets.bottom + 24 }]}>
          <View style={[styles.wideColumn, styles.wideFooter, { borderTopColor: colors.border }]}>
            {errorText}
            <View style={styles.wideFooterRow}>
              <View style={styles.fill}>{footnoteText}</View>
              <View style={styles.wideContinue}>{continueButton}</View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.phoneTop, { paddingTop: insets.top + 24 }]}>{progressRow}</View>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.phoneScroll}
        keyboardShouldPersistTaps="handled"
      >
        {heading}
        {children}
        {totals}
      </ScrollView>
      <View style={[styles.phoneFooter, { paddingBottom: insets.bottom + 16 }]}>
        {errorText}
        {continueButton}
        {footnoteText}
      </View>
    </KeyboardAvoidingView>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  progressRow: { flexDirection: "row", alignItems: "center" },
  textButton: { minHeight: 44, minWidth: 44, justifyContent: "center" },
  textButtonLabel: { fontSize: 15 },
  disabled: { opacity: 0.4 },
  heading: { gap: 8, paddingTop: 6 },
  headingWide: { gap: 16 },
  title: { fontSize: 32, lineHeight: 36 },
  titleWide: { fontSize: 44, lineHeight: 48 },
  explanation: { fontSize: 15, lineHeight: 21 },
  explanationWide: { fontSize: 17, lineHeight: 25 },
  footnote: { fontSize: 13, lineHeight: 18 },
  centred: { textAlign: "center" },
  phoneTop: { paddingHorizontal: 20 },
  phoneScroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 12 },
  phoneFooter: { paddingHorizontal: 20, paddingTop: 10, gap: 10 },
  wideScroll: { paddingHorizontal: 24, paddingBottom: 28, alignItems: "center" },
  wideColumn: { width: "100%", maxWidth: 920, gap: 28 },
  wideBody: { flexDirection: "row", gap: 32, alignItems: "flex-start" },
  wideLeft: { flexBasis: 320, flexGrow: 0, flexShrink: 1, gap: 16 },
  wideRight: { flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: 10 },
  wideFooterOuter: { paddingHorizontal: 24, alignItems: "center" },
  wideFooter: { borderTopWidth: 1, paddingTop: 20, gap: 12 },
  wideFooterRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  wideContinue: { minWidth: 200 },
});
