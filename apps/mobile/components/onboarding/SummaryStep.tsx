import { onboardingSummary, onboardingTotals, summaryFlockView } from "@flocknerd/shared";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { useTodayOnFocus } from "../../hooks/useToday";
import { requireOnboardingDone, type OnboardingState } from "../../lib/freshQuery";
import { finishTransition, summaryRowLabel, type OnboardingFlow } from "../../lib/onboardingFlow";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";
import { Card } from "../ui/Card";
import { TotalsStrip } from "./TotalsStrip";
import type { RenderStepFrame } from "./WelcomeStep";

type Breed = NonNullable<OnboardingState["flock"]>["breeds"][number];

/**
 * Step 5: what's ready (flock, breeds, first log), then the hand-off to Today. Finishing goes through the flow's
 * `submitFinish`: once `finish` has landed, a failed hand-off retries only the read and the navigation.
 */
export function SummaryStep({
  context,
  flock,
  breeds,
  flow,
  renderFrame,
}: {
  context: OnboardingState["context"] | null | undefined;
  flock: OnboardingState["flock"] | null | undefined;
  breeds: Breed[];
  flow: OnboardingFlow;
  renderFrame: RenderStepFrame;
}) {
  const { colors, type } = useTheme();
  const today = useTodayOnFocus();
  const router = useRouter();
  const utils = trpc.useUtils();
  const finish = trpc.onboarding.finish.useMutation();

  const rows = onboardingSummary({
    flock: summaryFlockView(flock ? { name: flock.name, type: flock.type } : null, context?.flock),
    breeds,
    firstEggLog: context?.firstEggLog,
  });

  const onContinue = () => {
    if (flow.busy() || flow.recoveryFailed()) return;
    void flow.submitFinish(
      () => finish.mutateAsync(),
      finishTransition({
        requireDone: () => requireOnboardingDone(utils),
        markStale: () => {
          // Today refetches these itself; their errors don't matter here.
          void utils.flocks.getFlocks.invalidate().catch(() => {});
          void utils.auth.getUser.invalidate().catch(() => {});
        },
        navigate: () => router.replace("/(app)/(tabs)"),
        haptic: () => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        },
      }),
    );
  };

  return renderFrame(
    <Card>
      {rows.map((row, i) => (
        <View
          key={row.kind}
          accessible
          accessibilityLabel={summaryRowLabel(row)}
          style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }]}
        >
          <Text style={[type.meta, styles.label, { color: colors.textAccent }]} maxFontSizeMultiplier={1.4}>
            {row.label}
          </Text>
          <View style={styles.values}>
            <Text
              style={[type.label, styles.value, { color: colors.text }]}
              numberOfLines={row.kind === "flock" ? 1 : undefined}
              maxFontSizeMultiplier={1.4}
            >
              {row.value}
            </Text>
            {row.detail ? (
              <Text style={[type.body, styles.detail, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
                {row.detail}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </Card>,
    onContinue,
    <TotalsStrip items={onboardingTotals(breeds, today).items} />,
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 12, minHeight: 52, paddingVertical: 10 },
  label: { minWidth: 84 },
  values: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, gap: 2 },
  value: { fontSize: 15, fontVariant: ["tabular-nums"] },
  detail: { fontSize: 13 },
});
