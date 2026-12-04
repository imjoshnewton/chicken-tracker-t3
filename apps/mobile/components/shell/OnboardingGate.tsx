import { useAuth, useUser } from "@clerk/clerk-expo";
import { DELETE_ACCOUNT_FAILED } from "@flocknerd/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { finishDeletedAccount } from "../../lib/accountDeleted";
import { resumeDeletion } from "../../lib/deleteAccount";
import { deletedMark } from "../../lib/deletedMarkStore";
import {
  GATE_COPY,
  createAuthSignal,
  createGateHold,
  gateRetry,
  gateRetryDelay,
  gateView,
  type AuthSignal,
  type GateHold,
  type GateView,
} from "../../lib/onboardingGate";
import { showErrorToast, showSuccessToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";
import { PrimaryButton } from "../ui/PrimaryButton";
import { pressedStyle } from "../ui/pressed";

/** The gate's read: the onboarding route uses the same options, so both share one query and one retry policy. */
export const GATE_QUERY_OPTIONS = { retry: gateRetry, retryDelay: gateRetryDelay };

const AuthSignalContext = createContext<AuthSignal | null>(null);

/**
 * One auth signal per mount of a signed-in group, fed by every query and mutation error in the client (through
 * the caches' `onError`, chained to any handler already there and restored on unmount).
 */
export function AuthSignalProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [signal] = useState(createAuthSignal);

  useLayoutEffect(() => {
    const queries = queryClient.getQueryCache().config;
    const mutations = queryClient.getMutationCache().config;
    const previousQuery = queries.onError;
    const previousMutation = mutations.onError;
    queries.onError = (...args) => {
      previousQuery?.(...args);
      signal.report(args[0]);
    };
    mutations.onError = (...args) => {
      previousMutation?.(...args);
      signal.report(args[0]);
    };
    return () => {
      queries.onError = previousQuery;
      mutations.onError = previousMutation;
    };
  }, [queryClient, signal]);

  return <AuthSignalContext.Provider value={signal}>{children}</AuthSignalContext.Provider>;
}

function useAuthSignal(): AuthSignal {
  const signal = useContext(AuthSignalContext);
  if (!signal) throw new Error("useGateState needs an AuthSignalProvider above it.");
  return signal;
}

const GateHoldContext = createContext<GateHold | null>(null);

/**
 * Holds the `(app)` gate on the app while `active` (the delete flow running or unfinished), so a request that fails
 * because of the deletion itself can't swap the screen away. Outside the gate it does nothing.
 */
export function useHoldGate(active: boolean) {
  const gateHold = useContext(GateHoldContext);
  useEffect(() => {
    if (!active || !gateHold) return;
    return gateHold.hold();
  }, [active, gateHold]);
}

const NEVER_HELD = () => false;
const NO_SUBSCRIPTION = () => () => {};

/** The gate's query and the view it leads to. */
export function useGateState(latchedApp: boolean, gateHold?: GateHold) {
  const signal = useAuthSignal();
  const signalValue = useSyncExternalStore(signal.subscribe, signal.current);
  const held = useSyncExternalStore(gateHold?.subscribe ?? NO_SUBSCRIPTION, gateHold?.held ?? NEVER_HELD);
  const query = trpc.onboarding.getState.useQuery(undefined, GATE_QUERY_OPTIONS);
  return { query, view: gateView(query, { latchedApp, signal: signalValue, held }) };
}

/** Sign out, drop every cached query and go to Sign in. A second press while one runs does nothing. */
export function useGateSignOut(): { signOut: () => Promise<void>; signingOut: boolean } {
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const running = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const deps = useRef({ signOut, queryClient, router });
  deps.current = { signOut, queryClient, router };

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setSigningOut(true);
    try {
      await deps.current.signOut();
    } catch (e) {
      console.warn("Sign out failed", e);
      running.current = false;
      setSigningOut(false);
      showErrorToast("Couldn't sign out. Try again.");
      return;
    }
    deps.current.queryClient.clear();
    deps.current.router.replace("/(auth)/sign-in");
  }, []);

  return { signOut: run, signingOut };
}

/** Retry for a tombstoned account: finish the deletion, then leave as a deleted account. One run per press. */
function useResumeDeletion() {
  const { signOut } = useAuth();
  const { user } = useUser();
  const queryClient = useQueryClient();
  const router = useRouter();
  const resume = trpc.auth.resumeAccountDeletion.useMutation();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deps = useRef({ signOut, user, queryClient, router, resume });
  deps.current = { signOut, user, queryClient, router, resume };

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    const d = deps.current;
    // Read before the account goes: Clerk's user is gone once the deletion finishes.
    const appleLinked = (d.user?.externalAccounts ?? []).some((a) => a.provider.toLowerCase().includes("apple"));
    // Finished elsewhere meanwhile (no row, or the Clerk user gone) leaves as deleted too.
    const outcome = await resumeDeletion({
      resume: () => d.resume.mutateAsync(),
      finish: () =>
        finishDeletedAccount(
          { revocation: null, appleLinked },
          {
            mark: (n) => deletedMark.mark(n),
            clearQueries: () => d.queryClient.clear(),
            signOut: () => d.signOut(),
            toSignIn: () => d.router.replace("/(auth)/sign-in"),
            notify: () => showSuccessToast("Your account was deleted."),
          },
        ),
    });
    if (outcome === "failed") {
      // The server failed, or the mark couldn't be saved: nothing navigated, so Retry stays available.
      running.current = false;
      setBusy(false);
      setError(DELETE_ACCOUNT_FAILED);
    }
  }, []);

  return { run, busy, error };
}

type MessageViewProps = {
  title: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
  onSignOut?: () => void;
  signingOut?: boolean;
};

function MessageView({ title, loading, error, onRetry, retrying, onSignOut, signingOut }: MessageViewProps) {
  const { colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);

  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  const busy = !!retrying || !!signingOut;
  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.column}>
        <Text
          accessibilityRole="header"
          style={[type.pushedTitle, styles.title, { color: colors.primary }]}
          maxFontSizeMultiplier={1.3}
        >
          {title}
        </Text>
        {loading ? <ActivityIndicator color={colors.primary} accessibilityLabel="Loading" /> : null}
        {error ? (
          <Text
            style={[type.body, styles.centred, { color: colors.warmText }]}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={1.4}
          >
            {error}
          </Text>
        ) : null}
        {onRetry ? (
          <PrimaryButton label="Retry" onPress={onRetry} loading={retrying} disabled={!!signingOut} />
        ) : null}
        {onSignOut ? (
          <Pressable
            onPress={onSignOut}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            accessibilityState={{ disabled: busy, busy: !!signingOut }}
            style={({ pressed }) => [styles.textButton, busy && styles.disabled, pressed && !busy && pressedStyle.pressed]}
          >
            <Text style={[type.label, styles.textButtonLabel, { color: colors.primary }]} maxFontSizeMultiplier={1.4}>
              Sign out
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function LoadingView() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ActivityIndicator color={colors.primary} accessibilityLabel="Loading" />
    </View>
  );
}

/** Signs out as soon as it shows: the session is no longer valid. Sign out stays as a button if that fails. */
function SignedOutView() {
  const { signOut, signingOut } = useGateSignOut();
  useEffect(() => {
    void signOut();
  }, [signOut]);
  return <MessageView title={GATE_COPY.signedOut} loading={signingOut} onSignOut={signOut} signingOut={signingOut} />;
}

function DeletingView() {
  const { signOut, signingOut } = useGateSignOut();
  const { run, busy, error } = useResumeDeletion();
  return (
    <MessageView
      title={GATE_COPY.deleting}
      error={error}
      onRetry={() => void run()}
      retrying={busy}
      onSignOut={() => void signOut()}
      signingOut={signingOut}
    />
  );
}

function RetryView({ title, onRetry, loading }: { title: string; onRetry?: () => void; loading?: boolean }) {
  const { signOut, signingOut } = useGateSignOut();
  return (
    <MessageView
      title={title}
      loading={loading}
      onRetry={onRetry}
      onSignOut={() => void signOut()}
      signingOut={signingOut}
    />
  );
}

/** Every view the gate shows that isn't the app or onboarding itself. Shared by the gate and the onboarding route. */
export function GateViews({ view, onRetry }: { view: Exclude<GateView, "app" | "onboarding">; onRetry: () => void }) {
  switch (view) {
    case "loading":
      return <LoadingView />;
    case "settingUp":
      return <RetryView title={GATE_COPY.settingUp} loading />;
    case "offline":
      return <RetryView title={GATE_COPY.offline} onRetry={onRetry} />;
    case "accountError":
      return <RetryView title={GATE_COPY.accountError} onRetry={onRetry} />;
    case "error":
      return <RetryView title={GATE_COPY.error} onRetry={onRetry} />;
    case "signedOut":
      return <SignedOutView />;
    case "deleting":
      return <DeletingView />;
  }
}

/**
 * The `(app)` gate: a new account goes to onboarding; the app shows once the read says onboarding is done, and
 * stays (latched) through later refetches, unless the session ends or the account is being deleted.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const [latched, setLatched] = useState(false);
  const [gateHold] = useState(createGateHold);
  const { query, view } = useGateState(latched, gateHold);

  useEffect(() => {
    if (view === "app" && !latched) setLatched(true);
  }, [view, latched]);

  if (view === "app") return <GateHoldContext.Provider value={gateHold}>{children}</GateHoldContext.Provider>;
  if (view === "onboarding") return <Redirect href="/onboarding" />;
  return <GateViews view={view} onRetry={() => void query.refetch()} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  column: { width: "100%", maxWidth: 400, gap: 16, alignItems: "stretch" },
  title: { textAlign: "center" },
  centred: { textAlign: "center" },
  textButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  textButtonLabel: { fontSize: 15 },
  disabled: { opacity: 0.4 },
});
