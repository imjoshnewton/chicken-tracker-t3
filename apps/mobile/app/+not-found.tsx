import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "../providers/ThemeProvider";

export default function NotFoundScreen() {
  const { colors, type } = useTheme();
  return (
    <>
      <Stack.Screen options={{ title: "Not found" }} />
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <Text style={[type.pushedTitle, { color: colors.text }]}>This screen doesn't exist.</Text>
        <Link href="/" accessibilityRole="link" accessibilityLabel="Go to the home screen" style={styles.link}>
          <Text style={[type.rowTitle, { color: colors.textAccent }]}>Go to the home screen</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  link: { marginTop: 16, paddingVertical: 14, minHeight: 44 },
});
