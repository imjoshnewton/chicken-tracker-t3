import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "./Card";
import { PrimaryButton } from "./PrimaryButton";

type StateCardProps = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  loading?: boolean;
};

/** A card for an error, empty or loading state: a message and one button, or a spinner while loading. */
export function StateCard({ message, actionLabel, onAction, loading }: StateCardProps) {
  const { colors, type } = useTheme();
  return (
    <Card style={styles.card}>
      <Text style={[type.body, { color: colors.text }]}>{message}</Text>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator color={colors.primary} accessibilityLabel="Loading" />
        </View>
      ) : actionLabel && onAction ? (
        <PrimaryButton tone="primary" label={actionLabel} onPress={onAction} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  spinner: { alignItems: "center", justifyContent: "center", minHeight: 44 },
});
