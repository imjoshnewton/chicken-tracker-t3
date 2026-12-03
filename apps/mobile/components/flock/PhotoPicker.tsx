import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { breedInitials } from "../../lib/flock";
import { useTheme } from "../../providers/ThemeProvider";
import { Icon, PillButton } from "../ui";

type PhotoPickerProps = {
  /** The photo to show: the one being uploaded, else the stored one; `null` shows the initials. */
  uri: string | null;
  label: string;
  busy: boolean;
  disabled: boolean;
  onPick(): void;
};

const SIZE = 72;

/** The breed form's photo: a round preview and a button that opens the photo library. */
export function PhotoPicker({ uri, label, busy, disabled, onPick }: PhotoPickerProps) {
  const { colors } = useTheme();
  // A photo that fails to load falls back to the initials; a new URI gets its own try.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const name = label || "Breed";
  const showPhoto = uri !== null && failedUri !== uri;

  return (
    <View style={styles.row}>
      <View
        style={[styles.preview, { backgroundColor: colors.surfaceMuted }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Photo of ${label || "new breed"}`}
      >
        {showPhoto ? (
          <Image
            source={{ uri }}
            style={styles.photo}
            contentFit="cover"
            accessible={false}
            onError={() => setFailedUri(uri)}
          />
        ) : (
          <Text style={[styles.initials, { color: colors.primary }]} maxFontSizeMultiplier={1.2}>
            {breedInitials(name)}
          </Text>
        )}
        <View style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Icon name="image" size={14} color={colors.primary} />
        </View>
      </View>
      <PillButton
        label={uri ? "Change photo" : "Choose photo"}
        accessibilityLabel={`${uri ? "Change" : "Choose"} photo for ${label || "new breed"}`}
        onPress={onPick}
        disabled={disabled}
        loading={busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 4 },
  preview: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: "center", justifyContent: "center" },
  photo: { width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  initials: { fontFamily: fontFamily.bodySemi, fontSize: 22 },
  badge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
