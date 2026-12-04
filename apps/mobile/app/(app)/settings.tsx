import { useAuth, useUser } from "@clerk/clerk-expo";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppearanceSheet } from "../../components/settings/AppearanceSheet";
import { DefaultFlockSheet } from "../../components/settings/DefaultFlockSheet";
import { ProfileCard } from "../../components/settings/ProfileCard";
import { SettingsRow } from "../../components/settings/SettingsRow";
import { Card, PushedHeader, ScreenColumn, SectionHeader, type SheetHandle } from "../../components/ui";
import { Column, Columns } from "../../components/wide/Columns";
import { pressedStyle } from "../../components/ui/pressed";
import { fontFamily } from "../../constants/theme";
import { useIsWide } from "../../hooks/useIsWide";
import {
  PRIVACY_POLICY_URL,
  appVersion,
  appearanceLabel,
  createSignOutGate,
  defaultFlockLabel,
  profileInitial,
  profileName,
  signInMethodLabel,
} from "../../lib/settings";
import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useChoreCompletions } from "../../providers/ChoreCompletionsProvider";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useAppearance, useTheme } from "../../providers/ThemeProvider";

export default function SettingsScreen() {
  const { colors } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const wide = useIsWide();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useUser();
  const { signOut } = useAuth();
  const { appearance } = useAppearance();
  const { flocks, saving, isSaving, saveFailures, retry } = useCurrentFlock();
  const chores = useChoreCompletions();
  const userQuery = trpc.auth.getUser.useQuery({ clerkId: "" });

  const defaultSheet = useRef<SheetHandle>(null);
  const appearanceSheet = useRef<SheetHandle>(null);

  // The gate lives as long as the screen; it reads the save lock and pending chores through refs, so a check made
  // inside a callback sees the current state, not the last render's.
  const deps = useRef({ isSaving, saveFailures, chores, signOut, queryClient, router });
  deps.current = { isSaving, saveFailures, chores, signOut, queryClient, router };
  const [waiting, setWaiting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [gate] = useState(() =>
    createSignOutGate({
      busy: () => deps.current.isSaving() || Object.keys(deps.current.chores.states).length > 0,
      failures: () => deps.current.saveFailures(),
      flushChores: () => deps.current.chores.controller.flush(),
      signOut: async () => {
        setSigningOut(true);
        try {
          await deps.current.signOut();
        } catch (e) {
          setSigningOut(false);
          showErrorToast("Couldn't sign out. Try again.");
          throw e;
        }
      },
      afterSignOut: () => {
        deps.current.queryClient.clear();
        deps.current.router.replace("/(auth)/sign-in");
      },
      onBlocked: () =>
        Alert.alert(
          "Not signed out",
          "A save didn't go through. Your entry is still on screen; try it again, then sign out.",
        ),
      onChange: setWaiting,
    }),
  );

  // Re-check a waiting sign out whenever a save or a chore completion settles.
  useEffect(() => {
    void gate.changed();
  }, [gate, saving, chores.states]);

  const onSignOut = () => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          void gate.request();
        },
      },
    ]);
  };

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      retry();
      await Promise.all([userQuery.refetch(), user?.reload().catch(() => {})]);
    } finally {
      setRefreshing(false);
    }
  };

  const email = user?.primaryEmailAddress?.emailAddress ?? null;
  const name = profileName({ fullName: user?.fullName ?? null, firstName: user?.firstName ?? null, email });
  const method = signInMethodLabel(
    (user?.externalAccounts ?? []).map((a) => a.provider),
    email,
  );

  const defaultId = (userQuery.data as { defaultFlock?: string | null } | null | undefined)?.defaultFlock;
  const userLoaded = userQuery.data !== undefined;
  const userFailed = !userLoaded && userQuery.isError && !userQuery.isFetching;
  const defaultLabel = userLoaded ? defaultFlockLabel(flocks, defaultId) : null;

  const busyButton = waiting || signingOut;
  const privacyUrl = PRIVACY_POLICY_URL;

  const profileCard = <ProfileCard name={name} initial={profileInitial(name)} method={method} />;

  const flockGroup =
    flocks.length > 0 ? (
      <View style={styles.section}>
        <SectionHeader title="Flock" />
        <Card padded={false} style={styles.card}>
          <SettingsRow
            title="Default flock"
            subtitle="Opens on the Today screen"
            value={defaultLabel ?? (userFailed ? "Couldn't load" : undefined)}
            trailing={
              defaultLabel === null && !userFailed ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : undefined
            }
            accessibilityLabel={
              defaultLabel !== null
                ? `Default flock, ${defaultLabel}`
                : userFailed
                  ? "Default flock, couldn't load. Try again"
                  : "Default flock, loading"
            }
            // Once a sign out is under way no new default is saved.
            disabled={busyButton}
            onPress={() => {
              if (gate.active()) return;
              if (userFailed) void userQuery.refetch();
              else if (userLoaded) defaultSheet.current?.present();
            }}
          />
        </Card>
      </View>
    ) : null;

  const appGroup = (
    <View style={styles.section}>
      <SectionHeader title="App" />
      <Card padded={false} style={styles.card}>
        <SettingsRow
          title="Appearance"
          value={appearanceLabel(appearance)}
          onPress={() => appearanceSheet.current?.present()}
          divider
        />
        {privacyUrl ? (
          <SettingsRow
            title="Privacy policy"
            onPress={() => void WebBrowser.openBrowserAsync(privacyUrl).catch(() => {})}
            divider
          />
        ) : null}
        <SettingsRow title="Version" value={appVersion(Constants.expoConfig)} valueTone="muted" />
      </Card>
    </View>
  );

  const signOutButton = (
    <Pressable
      onPress={onSignOut}
      disabled={busyButton}
      accessibilityRole="button"
      accessibilityLabel={waiting ? "Finishing saves" : "Sign out"}
      accessibilityState={{ disabled: busyButton, busy: busyButton }}
      style={({ pressed }) => [
        styles.signOut,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && !busyButton && pressedStyle.pressed,
      ]}
    >
      {busyButton ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      <Text style={[styles.signOutText, { color: colors.primary }]} numberOfLines={1} maxFontSizeMultiplier={1.6}>
        {waiting ? "Finishing saves…" : "Sign out"}
      </Text>
    </Pressable>
  );

  const deleteDisabled = busyButton || gate.active();
  const deleteAccountLink = (
    <Pressable
      onPress={() => {
        if (gate.active()) return;
        router.push("/(app)/delete-account");
      }}
      disabled={deleteDisabled}
      accessibilityRole="button"
      accessibilityLabel="Delete account"
      accessibilityState={{ disabled: deleteDisabled }}
      style={({ pressed }) => [
        styles.deleteAccount,
        deleteDisabled && styles.dimmed,
        pressed && !deleteDisabled && pressedStyle.pressed,
      ]}
    >
      <Text style={[styles.deleteAccountText, { color: colors.warmText }]} maxFontSizeMultiplier={1.4}>
        Delete account
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenColumn style={[styles.column, { paddingTop: 24 + top }]}>
          <PushedHeader showBack={!wide} title="Settings" />
          {wide ? (
            <Text style={[styles.subtitle, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
              Account and preferences
            </Text>
          ) : null}
          {wide ? (
            <Columns>
              <Column basis={300}>
                {profileCard}
                {signOutButton}
                {deleteAccountLink}
              </Column>
              <Column basis={460} grow={1.8}>
                {flockGroup}
                {appGroup}
              </Column>
            </Columns>
          ) : (
            <>
              {profileCard}
              {flockGroup}
              {appGroup}
              {signOutButton}
              {deleteAccountLink}
            </>
          )}
        </ScreenColumn>
      </ScrollView>
      <DefaultFlockSheet ref={defaultSheet} signOutActive={gate.active} />
      <AppearanceSheet ref={appearanceSheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  subtitle: { fontFamily: fontFamily.bodyMedium, fontSize: 14, marginTop: -4 },
  section: { gap: 6 },
  card: { paddingHorizontal: 14 },
  signOut: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  signOutText: { fontFamily: fontFamily.bodySemi, fontSize: 16 },
  deleteAccount: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  deleteAccountText: { fontFamily: fontFamily.bodySemi, fontSize: 14, textAlign: "center" },
  dimmed: { opacity: 0.5 },
});
