import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui";

type ProfileCardProps = { name: string; initial: string; method: string };

/** The signed-in account: initial circle, name and sign-in method, read as one element. */
export function ProfileCard({ name, initial, method }: ProfileCardProps) {
  const { colors } = useTheme();
  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.row} accessible accessibilityLabel={`${name}, ${method}`}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text style={[styles.initial, { color: colors.onPrimary }]} maxFontSizeMultiplier={1.2}>
            {initial}
          </Text>
        </View>
        <View style={styles.text}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2} maxFontSizeMultiplier={1.6}>
            {name}
          </Text>
          <Text style={[styles.method, { color: colors.textMuted }]} numberOfLines={2} maxFontSizeMultiplier={1.6}>
            {method}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  initial: { fontFamily: fontFamily.display, fontSize: 20 },
  text: { flex: 1 },
  name: { fontFamily: fontFamily.bodySemi, fontSize: 16 },
  method: { fontFamily: fontFamily.body, fontSize: 13 },
});
