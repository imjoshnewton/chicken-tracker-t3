import {
  seasonNote,
  type MonthString,
} from "@flocknerd/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fontFamily } from "../../../../constants/theme";
import { MonthStepper } from "../../../../components/summary/MonthStepper";
import { SummaryHero } from "../../../../components/summary/SummaryHero";
import { TrendBars } from "../../../../components/trends/TrendBars";
import {
  BarRow,
  Card,
  IconButton,
  PrimaryButton,
  PushedHeader,
  ScreenColumn,
  SectionHeader,
  StateCard,
  StatStrip,
} from "../../../../components/ui";
import { Column, Columns } from "../../../../components/wide/Columns";
import { StatTiles } from "../../../../components/wide/StatTiles";
import { waitFor } from "../../../../components/wide/waitFor";
import { useIsWide } from "../../../../hooks/useIsWide";
import { latitudeWaitable, useFlockLatitude, useRefetchFlockLocation } from "../../../../hooks/useFlockLatitude";
import { useTodayOnFocus } from "../../../../hooks/useToday";
import { formatPerDay, formatTarget } from "../../../../lib/money";
import {
  monthStepper,
  monthTitle,
  spendingRows,
  spendingTotal,
  summaryAverageTarget,
  summaryBreedRows,
  summaryHeadline,
  summaryMonthParam,
  summaryShareText,
  summaryStripItems,
  type MonthSummary,
} from "../../../../lib/summary";
import { showErrorToast } from "../../../../lib/toast";
import { breedRateA11yLabel, type BreedInfo } from "../../../../lib/trends";
import { trpc } from "../../../../lib/trpc";
import { summaryChart, summaryTiles } from "../../../../lib/wide";
import { useCurrentFlock } from "../../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../../providers/ThemeProvider";

function isNotFound(error: { data?: { code?: string } | null } | null | undefined): boolean {
  return error?.data?.code === "NOT_FOUND";
}

export default function SummaryScreen() {
  const { colors, hero, type } = useTheme();
  const wide = useIsWide();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const today = useTodayOnFocus();
  const params = useLocalSearchParams<{ flockId: string; month?: string }>();
  const flockId = typeof params.flockId === "string" ? params.flockId : "";
  const enabled = flockId !== "";
  const currentFlock = useCurrentFlock();
  const utils = trpc.useUtils();
  // The name only falls back once the flock list has loaded without this flock; before that it is unknown.
  const flocksReady = !currentFlock.isLoading && !currentFlock.error;
  const flockName = flocksReady
    ? (currentFlock.flocks.find((f) => f.id === flockId)?.name ?? "Your flock")
    : null;

  // A missing, malformed or future month (from a link) falls back to the month in progress.
  const [selected, setSelected] = useState<MonthString>(() => summaryMonthParam(params.month, today));
  useEffect(() => {
    // A new month param (a link opened onto this screen) wins over the stepper's last choice.
    if (params.month !== undefined) setSelected(summaryMonthParam(params.month, today));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.month]);
  // Re-checked against today on every render, so the month can never run past the month in progress.
  const month = summaryMonthParam(selected, today);

  const changeMonth = (m: MonthString) => {
    setSelected(m);
    router.setParams({ month: m });
  };

  const retry = (count: number, error: { data?: { code?: string } | null }) => !isNotFound(error) && count < 2;
  // No placeholder data: a month change shows loading, never the previous month's numbers.
  const summaryQuery = trpc.stats.getMonthSummary.useQuery({ flockId, month, today }, { enabled, retry });
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId, includeDeleted: true }, { enabled, retry });

  const summary = summaryQuery.data as MonthSummary | undefined;
  const breeds = (breedsQuery.data ?? null) as BreedInfo[] | null;
  const latitude = useFlockLatitude(flockId);
  const refetchLocation = useRefetchFlockLocation(flockId);
  // The month's average seasonal target, from live breeds only (the full list still feeds the breed rows).
  const target = useMemo(() => {
    if (!summary || !breeds || latitude === null) return null;
    return summaryAverageTarget(
      summary,
      breeds.filter((b) => !b.deleted),
      latitude,
    );
  }, [summary, breeds, latitude]);
  const note = latitude !== null && target !== null && target > 0 ? seasonNote(`${month}-15`, latitude) : null;
  const loaded = summary !== undefined && target !== null && flockName !== null;

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    if (!enabled) return;
    setRefreshing(true);
    try {
      // The provider's flock list too, so a renamed flock's name in the headline updates.
      await Promise.all([summaryQuery.refetch(), breedsQuery.refetch(), utils.flocks.getFlocks.refetch(), refetchLocation()]);
    } finally {
      setRefreshing(false);
    }
  };

  const sharing = useRef(false);
  const onShare = async () => {
    // Captured at tap: the text is the month on screen now.
    if (sharing.current || !summary || target === null || flockName === null) return;
    const message = summaryShareText(summary, flockName, target);
    sharing.current = true;
    try {
      await Share.share({ message });
    } catch {
      showErrorToast("Couldn't share.");
    } finally {
      sharing.current = false;
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/(tabs)");
  };

  // The flock list (for the name in the headline) waits like a query; its retry goes through the provider.
  const flocksWaitable: Parameters<typeof waitFor>[0][number] = {
    isError: !!currentFlock.error,
    isFetching: currentFlock.isLoading,
    data: flocksReady ? currentFlock.flocks : undefined,
    refetch: async () => currentFlock.retry(),
  };

  const stepper = monthStepper(month, today);
  const breedColors = [colors.primary, colors.chartMid, colors.chartSoft];
  const spendingColors = { warm: hero.warm, warmSoft: colors.warmSoft };

  let body: React.ReactNode;
  if (!enabled || isNotFound(summaryQuery.error) || isNotFound(breedsQuery.error)) {
    body = <StateCard message="This flock isn't available" actionLabel="Go back" onAction={goBack} />;
  } else {
    const headWait = waitFor([summaryQuery, breedsQuery, flocksWaitable, latitudeWaitable(latitude)], "this month");
    let head: React.ReactNode = headWait;
    let byBreed: React.ReactNode = null;
    if (!headWait && summary && breeds && target !== null && flockName !== null) {
      const rows = summaryBreedRows(summary, breeds);
      let position = 0;
      const chart = wide ? summaryChart(summary, target, flockName) : null;
      head = chart ? (
        <>
          <Columns stretch>
            <Column basis={300}>
              <SummaryHero headline={summaryHeadline(summary, flockName, target)} size="large" note={note} />
            </Column>
            <Column basis={460} grow={2}>
              <Card padded={false} style={styles.chartCard}>
                <View style={styles.chartHead}>
                  <Text
                    accessibilityRole="header"
                    style={[type.section, styles.chartTitle, { color: colors.primary }]}
                    maxFontSizeMultiplier={1.4}
                  >
                    Day by day
                  </Text>
                  {target > 0 ? (
                    <Text
                      style={[styles.chartNote, { color: colors.textAccent }]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.4}
                    >
                      {`Target ${formatTarget(target)}`}
                    </Text>
                  ) : null}
                </View>
                <TrendBars
                  bars={chart.bars}
                  targetRatio={chart.targetRatio}
                  fromLabel={chart.fromLabel}
                  toLabel={chart.toLabel}
                  a11y={{ label: chart.label, value: chart.description }}
                  barHeight={150}
                />
              </Card>
            </Column>
          </Columns>
          <StatTiles tiles={summaryTiles(summary)} />
        </>
      ) : (
        <>
          <SummaryHero headline={summaryHeadline(summary, flockName, target)} note={note} />
          <StatStrip variant="card" items={summaryStripItems(summary)} />
        </>
      );
      byBreed = (
        <Card padded={false} style={styles.listCard}>
          {rows.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
              Add breeds to see eggs by breed
            </Text>
          ) : (
            rows.map((row, i) => {
              const color =
                row.tone === "unattributed" ? colors.sage : breedColors[position++ % breedColors.length]!;
              return (
                <BarRow
                  key={row.key}
                  label={row.label}
                  value={formatPerDay(row.perDay)}
                  ratio={row.ratio}
                  color={color}
                  divider={i < rows.length - 1}
                  accessibilityLabel={breedRateA11yLabel(row)}
                />
              );
            })
          )}
        </Card>
      );
    }

    // A failed summary already shows its error card (with retry) at the head; the spending card doesn't repeat it.
    const summaryFailed = summaryQuery.data === undefined && summaryQuery.isError && !summaryQuery.isFetching;
    const spendWait = summaryFailed ? null : waitFor([summaryQuery], "spending");
    let spending: React.ReactNode = spendWait;
    if (!spendWait && summary) {
      const rows = spendingRows(summary);
      spending = (
        <Card padded={false} style={styles.listCard}>
          {rows.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
              No expenses this month
            </Text>
          ) : (
            rows.map((row, i) => (
              <BarRow
                key={row.key}
                label={row.label}
                value={row.value}
                ratio={row.ratio}
                color={spendingColors[row.tone]}
                divider={i < rows.length - 1}
                accessibilityLabel={row.accessibilityLabel}
              />
            ))
          )}
        </Card>
      );
    }

    const spendingSection = spending ? (
      <View style={styles.section}>
        <SectionHeader title="Spending" note={summary ? spendingTotal(summary) : null} />
        {spending}
      </View>
    ) : null;
    const byBreedSection = byBreed ? (
      <View style={styles.section}>
        <SectionHeader title="By breed" note="eggs a day" />
        {byBreed}
      </View>
    ) : null;

    body = wide ? (
      <>
        {head}
        {byBreedSection || spendingSection ? (
          <Columns>
            {byBreedSection ? <Column basis={320}>{byBreedSection}</Column> : null}
            {spendingSection ? <Column basis={320}>{spendingSection}</Column> : null}
          </Columns>
        ) : null}
      </>
    ) : (
      <>
        <MonthStepper stepper={stepper} onChange={changeMonth} />
        {head}
        {spendingSection}
        {byBreedSection}
        <PrimaryButton label="Share summary" onPress={() => void onShare()} disabled={!loaded} />
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenColumn style={[styles.column, wide && styles.columnWide, { paddingTop: 24 + top }]}>
          <PushedHeader
            title={monthTitle(month)}
            right={
              wide ? (
                <View style={styles.headerActions}>
                  <IconButton
                    icon="back"
                    onPress={() => changeMonth(stepper.prev.month)}
                    accessibilityLabel={stepper.prev.accessibilityLabel}
                    iconSize={18}
                    iconStrokeWidth={2.5}
                  />
                  <IconButton
                    icon="chevronRight"
                    onPress={() => {
                      if (stepper.next) changeMonth(stepper.next.month);
                    }}
                    accessibilityLabel={stepper.next?.accessibilityLabel ?? "Next month"}
                    iconSize={18}
                    iconStrokeWidth={2.5}
                    disabled={!stepper.next}
                  />
                  <PrimaryButton
                    size="compact"
                    label="Share summary"
                    onPress={() => void onShare()}
                    disabled={!loaded}
                  />
                </View>
              ) : (
                <IconButton
                icon="share"
                onPress={() => void onShare()}
                accessibilityLabel="Share summary"
                iconSize={18}
                iconStrokeWidth={2.2}
                disabled={!loaded}
              />
              )
            }
          />
          {body}
        </ScreenColumn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  columnWide: { gap: 20 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  chartCard: { borderRadius: 24, padding: 20, gap: 14 },
  chartHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  chartTitle: { flexShrink: 1 },
  chartNote: { fontFamily: fontFamily.body, fontSize: 13, fontVariant: ["tabular-nums"] },
  section: { gap: 6 },
  listCard: { paddingHorizontal: 14 },
  empty: { fontFamily: fontFamily.body, fontSize: 15, paddingVertical: 14 },
});
