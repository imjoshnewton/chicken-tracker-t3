import { ClerkProvider, ClerkLoaded, useAuth } from "@clerk/clerk-expo";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { useFonts } from "expo-font";
import { Slot, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";

import { fontAssets } from "../constants/theme";
import { authRoute } from "../lib/accountDeleted";
import { tokenCache } from "../lib/auth";
import { deletedMark, useDeletedMark } from "../lib/deletedMarkStore";
import { ThemeProvider, useTheme } from "../providers/ThemeProvider";
import { TRPCProvider } from "../providers/TRPCProvider";

const CLERK_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

export { ErrorBoundary } from "expo-router";

export const unstable_settings = {
  initialRouteName: "(app)",
};

SplashScreen.preventAutoHideAsync();

// Demo mode (screenshots): no LogBox warning toasts over the captured screens.
if (process.env.EXPO_PUBLIC_DEMO === "1") LogBox.ignoreAllLogs(true);

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, signOut } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { loaded: markLoaded, notice } = useDeletedMark();
  const deleted = notice !== null;

  useEffect(() => {
    void deletedMark.load();
  }, []);

  // A deleted account's session that outlived the deletion is signed out; the mark keeps it out meanwhile.
  useEffect(() => {
    if (isLoaded && markLoaded && deleted && isSignedIn) void signOut().catch(() => {});
  }, [isLoaded, markLoaded, deleted, isSignedIn, signOut]);

  useEffect(() => {
    if (!isLoaded || !markLoaded) return;

    // The component gallery is reachable without signing in, in development builds only.
    if (__DEV__ && segments[0] === "dev") return;

    const route = authRoute({
      isSignedIn: !!isSignedIn,
      deleted,
      inAuthGroup: segments[0] === "(auth)",
    });
    if (route === "toSignIn") router.replace("/(auth)/sign-in");
    else if (route === "toApp") router.replace("/(app)/(tabs)");
  }, [isLoaded, markLoaded, deleted, isSignedIn, segments]);

  return <>{children}</>;
}

function AppStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === "dark" ? "light" : "dark"} />;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    ...fontAssets,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <ClerkProvider
      publishableKey={CLERK_PUBLISHABLE_KEY}
      tokenCache={tokenCache}
    >
      <ClerkLoaded>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ThemeProvider>
            <AppStatusBar />
            <TRPCProvider>
              <BottomSheetModalProvider>
                <AuthGate>
                  <Slot />
                </AuthGate>
              </BottomSheetModalProvider>
            </TRPCProvider>
          </ThemeProvider>
        </GestureHandlerRootView>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
