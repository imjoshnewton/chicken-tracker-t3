import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "./Card";
import { PrimaryButton } from "./PrimaryButton";

type StateCardProps = {
  message: string;
  /** A heading above the message (header role); the message is then muted body text. */
  title?: string;
  loading?: boolean;
} & (
  | { actionLabel: string; onAction: () => void; actionTone?: "action" | "primary" }
  | { actionLabel?: undefined; onAction?: undefined; actionTone?: undefined }
);

/** A card for an error, empty or loading state: a message and one button, or a spinner while loading. */
export function StateCard({ message, title, actionLabel, onAction, actionTone = "primary", loading }: StateCardProps) {
  const { colors, type } = useTheme();
  return (
    <Card style={styles.card}>
      {title ? (
        <Text style={[type.section, { color: colors.primary }]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <Text style={[type.body, { color: title ? colors.textMuted : colors.text }]}>{message}</Text>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator color={colors.primary} accessibilityLabel="Loading" />
        </View>
      ) : actionLabel && onAction ? (
        <PrimaryButton tone={actionTone} label={actionLabel} onPress={onAction} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  spinner: { alignItems: "center", justifyContent: "center", minHeight: 44 },
});
