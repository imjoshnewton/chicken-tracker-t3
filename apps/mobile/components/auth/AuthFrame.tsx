import { useEffect, type ReactNode, type Ref } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { useIsWide } from "../../hooks/useIsWide";
import { useTheme } from "../../providers/ThemeProvider";
import { CHICKEN_BODY, CHICKEN_COMB, CHICKEN_VIEWBOX } from "../shell/LogoMark";
import { pressedStyle } from "../ui/pressed";

/** The chicken mark is 580 x 752. */
const MARK_RATIO = 752 / 580;

function BrandPanel({ wide }: { wide: boolean }) {
  const { hero, colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  const markWidth = wide ? 170 : 120;
  return (
    <View
      style={[
        wide ? styles.panelWide : styles.panel,
        { backgroundColor: hero.bg },
        !wide && { paddingTop: insets.top },
      ]}
    >
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <Svg width={markWidth} height={Math.round(markWidth * MARK_RATIO)} viewBox={CHICKEN_VIEWBOX}>
          {CHICKEN_BODY.map((d) => (
            <Path key={d.slice(0, 16)} d={d} fill={hero.text} />
          ))}
          <Path d={CHICKEN_COMB} fill={colors.action} />
        </Svg>
      </View>
      <Text
        accessibilityRole="header"
        style={[type.heroCount, wide ? styles.brandWide : styles.brand, { color: hero.text }]}
        maxFontSizeMultiplier={1.3}
      >
        FlockNerd
      </Text>
      <Text
        style={[type.body, { fontSize: wide ? 20 : 16, color: hero.muted }]}
        maxFontSizeMultiplier={1.4}
      >
        Flock stats for nerds
      </Text>
    </View>
  );
}

/**
 * Sign in / Sign up frame (SignIn.html, wide/SignIn.html). Phone: a 400 pt brand panel above the
 * form column. Wide: the panel on the left, the form on the right, capped at 400 pt and centred.
 */
export function AuthFrame({ title, children }: { title?: string; children: ReactNode }) {
  const { colors, type } = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();

  const heading = title ? (
    <Text
      accessibilityRole="header"
      style={[type.wideTitle, styles.title, { color: colors.primary }]}
      maxFontSizeMultiplier={1.3}
    >
      {title}
    </Text>
  ) : null;

  if (wide) {
    return (
      <View style={[styles.fill, styles.row, { backgroundColor: colors.bg }]}>
        <BrandPanel wide />
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={[
              styles.wideScroll,
              { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 48 },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.wideColumn}>
              {heading}
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <BrandPanel wide={false} />
        <View style={styles.column}>
          {heading}
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type AuthFieldProps = Omit<TextInputProps, "style" | "accessibilityLabel"> & {
  label: string;
  error?: string | null;
  inputRef?: Ref<TextInput>;
};

/**
 * A sign-in text field. Phone shows the label as the placeholder (SignIn.html); wide shows it
 * above the field (wide/SignIn.html). An error shows under the field in `warmText` and is announced.
 */
export function AuthField({ label, error, inputRef, editable, ...input }: AuthFieldProps) {
  const { colors, type, radius } = useTheme();
  const wide = useIsWide();

  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  return (
    <View style={styles.field}>
      {wide ? (
        <Text style={[type.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={inputRef}
        {...input}
        editable={editable}
        placeholder={wide ? undefined : label}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        accessibilityHint={error ?? undefined}
        accessibilityState={{ disabled: editable === false }}
        maxFontSizeMultiplier={1.4}
        style={[
          type.body,
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.warmText : colors.border,
            borderRadius: radius.input + 2,
          },
          editable === false && styles.inputDisabled,
        ]}
      />
      {error ? (
        <Text style={[type.body, { fontSize: 14, color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A 44 pt text button or link in the primary colour. */
export function AuthLink({
  label,
  onPress,
  role = "link",
  disabled,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  role?: "link" | "button";
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors, type } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => [styles.link, disabled && styles.inputDisabled, pressed && !disabled && pressedStyle.pressed]}
    >
      <Text style={[type.label, styles.linkText, { color: colors.primary }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 15 },
  field: { gap: 6 },
  input: { minHeight: 52, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16 },
  inputDisabled: { opacity: 0.6 },
  fill: { flex: 1 },
  row: { flexDirection: "row" },
  panel: {
    minHeight: 400,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingHorizontal: 20,
  },
  panelWide: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18, padding: 48 },
  brand: { fontSize: 44, lineHeight: 48, textAlign: "center" },
  brandWide: { fontSize: 64, lineHeight: 68, textAlign: "center" },
  column: { paddingHorizontal: 20, paddingTop: 16, gap: 10 },
  wideScroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 32 },
  wideColumn: { width: "100%", maxWidth: 400, alignSelf: "center", gap: 12 },
  title: { marginBottom: 8 },
});
