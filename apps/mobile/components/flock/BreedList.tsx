import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import type { FlockBreedRow } from "../../lib/flock";
import { useTheme } from "../../providers/ThemeProvider";
import { Card, Icon } from "../ui";
import { pressedStyle } from "../ui/pressed";

type BreedListProps = { rows: FlockBreedRow[]; onPress(row: FlockBreedRow): void };

/** A breed's photo, or its initials on the breed's tone (also the wide Breeds table's avatar). */
export function BreedAvatar({ row }: { row: Pick<FlockBreedRow, "imageUrl" | "initials" | "tone"> }) {
  const { colors } = useTheme();
  // Like FlockPhoto: a photo that fails to load falls back to the initials.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const fills = {
    warm: { bg: colors.warmMuted, fg: colors.warmText },
    primary: { bg: colors.surfaceMuted, fg: colors.primary },
    action: { bg: colors.actionMuted, fg: colors.onActionMuted },
  } as const;
  const tone = fills[row.tone];

  if (row.imageUrl !== null && failedUri !== row.imageUrl) {
    const uri = row.imageUrl;
    return (
      <Image
        source={{ uri }}
        style={[styles.avatar, { backgroundColor: tone.bg }]}
        contentFit="cover"
        accessible={false}
        onError={() => setFailedUri(uri)}
      />
    );
  }
  return (
    <View style={[styles.avatar, styles.initialsBox, { backgroundColor: tone.bg }]}>
      <Text style={[styles.initials, { color: tone.fg }]} maxFontSizeMultiplier={1.2}>
        {row.initials}
      </Text>
    </View>
  );
}

export function BreedList({ rows, onPress }: BreedListProps) {
  const { colors, type } = useTheme();
  return (
    <Card padded={false} style={styles.card}>
      {rows.length === 0 ? (
        <Text style={[type.body, styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          No breeds yet
        </Text>
      ) : (
        rows.map((row, index) => (
          <Pressable
            key={row.id}
            onPress={() => onPress(row)}
            accessibilityRole="button"
            accessibilityLabel={row.accessibilityLabel}
            style={({ pressed }) => [
              styles.row,
              index < rows.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
              pressed && pressedStyle.pressed,
            ]}
          >
            <BreedAvatar row={row} />
            <View style={styles.text}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.4}>
                {row.label}
              </Text>
              <Text
                style={[type.meta, styles.meta, { color: colors.textMuted }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
              >
                {row.meta}
              </Text>
            </View>
            <Icon name="chevronRight" size={16} strokeWidth={2.5} color={colors.sage} />
          </Pressable>
        ))
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 14 },
  empty: { paddingVertical: 16 },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  avatar: { width: 36, height: 36, borderRadius: 18, flexShrink: 0 },
  initialsBox: { alignItems: "center", justifyContent: "center" },
  initials: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  text: { flex: 1 },
  title: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  meta: { fontVariant: ["tabular-nums"] },
});
