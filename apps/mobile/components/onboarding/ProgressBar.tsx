import { onboardingProgress } from "@flocknerd/shared";
import { StyleSheet, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";

/** Five 6 pt segments: done in `primary`, the rest in `track`. Read as one image, "Step n of 5". */
export function ProgressBar({ step }: { step: number }) {
  const { colors } = useTheme();
  const progress = onboardingProgress(step);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="image"
      accessibilityLabel={progress.accessibleLabel}
    >
      {progress.segments.map((done, i) => (
        <View key={i} style={[styles.segment, { backgroundColor: done ? colors.primary : colors.track }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", gap: 6 },
  segment: { flex: 1, height: 6, borderRadius: 3 },
});
