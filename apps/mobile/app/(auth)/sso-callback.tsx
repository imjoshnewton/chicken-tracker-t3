import { useAuth } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";

export default function SSOCallbackScreen() {
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const { colors } = useTheme();

  useEffect(() => {
    if (isSignedIn) {
      router.replace("/(app)/(tabs)");
    }
  }, [isSignedIn]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Signing in" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
});
