import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "./IconButton";

type PushedHeaderProps = {
  title: string;
  /** Defaults to going back, or to the tabs when there is nothing to go back to (opened from a link). */
  onBack?: () => void;
  right?: ReactNode;
  /** false hides the back button (the wide sidebar is the way out); the title keeps its left edge. */
  showBack?: boolean;
  /** Shows Back as disabled (and ignores presses), e.g. while the screen can't be left. */
  backDisabled?: boolean;
};

function defaultBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/(app)/(tabs)");
}

/** Header for pushed screens (no native header): back button, title, optional control on the right. */
export function PushedHeader({
  title,
  onBack = defaultBack,
  right,
  showBack = true,
  backDisabled = false,
}: PushedHeaderProps) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.row}>
      {showBack ? (
        <IconButton
          icon="back"
          onPress={onBack}
          accessibilityLabel="Back"
          size={44}
          iconSize={18}
          iconStrokeWidth={2.5}
          disabled={backDisabled}
        />
      ) : null}
      <Text
        accessibilityRole="header"
        numberOfLines={2}
        maxFontSizeMultiplier={1.3}
        style={[type.pushedTitle, styles.title, { color: colors.primary }]}
      >
        {title}
      </Text>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1 },
  right: { flexShrink: 0 },
});
