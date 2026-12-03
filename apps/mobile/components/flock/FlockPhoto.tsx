import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet } from "react-native";

type FlockPhotoProps = { uri: string | null; name: string };

/** The flock's photo, or nothing when there is none or it fails to load. */
export function FlockPhoto({ uri, name }: FlockPhotoProps) {
  // Remembers which URI failed, so a new photo after an edit gets its own try.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (uri === null || failedUri === uri) return null;
  return (
    <Image
      source={{ uri }}
      style={styles.photo}
      contentFit="cover"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Photo of ${name}`}
      onError={() => setFailedUri(uri)}
    />
  );
}

const styles = StyleSheet.create({
  photo: { width: "100%", height: 112, borderRadius: 20 },
});
