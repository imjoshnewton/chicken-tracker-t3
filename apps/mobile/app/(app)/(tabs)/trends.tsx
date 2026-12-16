import { averageTarget, flockBirds, type DateOnly } from "@flocknerd/shared";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../../../components/AddFlockModal";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import { BreedRates } from "../../../components/trends/BreedRates";
import { TrendChart } from "../../../components/trends/TrendChart";
import { TrendStats } from "../../../components/trends/TrendStats";
import { Column, Columns } from "../../../components/wide/Columns";
import { SpendingCard } from "../../../components/wide/SpendingCard";
import { StatTiles } from "../../../components/wide/StatTiles";
import { waitFor } from "../../../components/wide/waitFor";
import { WideHeader } from "../../../components/wide/WideHeader";
import {
  ScreenColumn,
  ScreenHeader,
  SegmentedControl,
  StateCard,
  useTabBarInset,
  type SheetHandle,
} from "../../../components/ui";
import { useIsWide } from "../../../hooks/useIsWide";
import { latitudeWaitable, useFlockLatitude, useRefetchFlockLocation } from "../../../hooks/useFlockLatitude";
import { useTodayOnFocus } from "../../../hooks/useToday";
import { formatMoney } from "../../../lib/money";
import {
  TRENDS_RANGE_OPTIONS,
  breedRateRows,
  buildTrendBars,
  trendChartA11y,
  trendStats,
  trendsAxisLabels,
  trendsSummary,
  trendsWindow,
  type TrendsRange,
} from "../../../lib/trends";
import { trpc } from "../../../lib/trpc";
import { spendingRows, trendTiles } from "../../../lib/wide";
import { useCurrentFlock } from "../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../providers/ThemeProvider";

export default function TrendsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const inset = useTabBarInset();
  const wide = useIsWide();
  const today = useTodayOnFocus();
  const { flockId, flock, flocks, isLoading, error, retry } = useCurrentFlock();

  const switcher = useRef<SheetHandle>(null);
  const [showAddFlock, setShowAddFlock] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<TrendsRange>("30d");

  // Derived from today on every render, so a screen left open past midnight reads the new day's window.
  const w = trendsWindow(range, today);
  const input = { flockId: flockId ?? "", from: w.from, to: w.to };
  const enabled = !!flockId;
  // No placeholder data: a new range or flock shows loading, never the previous range's numbers.
  const totalsQuery = trpc.stats.getDailyTotals.useQuery(input, { enabled });
  const expensesQuery = trpc.stats.getRangeExpenses.useQuery(input, { enabled });
  const ratesQuery = trpc.stats.getBreedRates.useQuery(input, { enabled });
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId: flockId ?? "", includeDeleted: true }, { enabled });

  const breeds = breedsQuery.data ?? null;
  const liveBreeds = useMemo(() => (breeds ? breeds.filter((b) => !b.deleted) : null), [breeds]);
  const latitude = useFlockLatitude(flockId ?? "");
  const refetchLocation = useRefetchFlockLocation(flockId ?? "");
  const birds = liveBreeds ? flockBirds(liveBreeds) : null;

  const totals = totalsQuery.data as { date: DateOnly; total: number }[] | undefined;
  const summary = useMemo(() => (totals ? trendsSummary(totals, w) : null), [totals, w.from, w.to]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (!flockId) {
        retry();
        return;
      }
      await Promise.all([totalsQuery.refetch(), expensesQuery.refetch(), ratesQuery.refetch(), breedsQuery.refetch(), refetchLocation()]);
    } finally {
      setRefreshing(false);
    }
  };

  const onFlockPress = () => {
    if (flocks.length > 1) switcher.current?.present();
    else if (flockId) router.push(`/(app)/flocks/${flockId}`);
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading" />
      </View>
    );
  } else if (error) {
    body = <StateCard message="Couldn't load your flocks." actionLabel="Try again" onAction={retry} />;
  } else if (!flockId || !flock) {
    body = (
      <StateCard
        title="Add your first flock"
        message="Add a flock to see how your hens are laying."
        actionLabel="Add a flock"
        onAction={() => setShowAddFlock(true)}
      />
    );
  } else {
    const chartWait = waitFor([totalsQuery, breedsQuery, latitudeWaitable(latitude)], "eggs");
    let chart: React.ReactNode = chartWait;
    if (!chartWait && totals && summary && liveBreeds && latitude !== null) {
      // The shown window's own average, so the line matches the bars it sits on.
      const target = averageTarget(liveBreeds, w.from, w.to, latitude);
      const { bars, targetRatio } = buildTrendBars(totals, w, target, summary.bestDay?.date ?? null);
      const { fromLabel, toLabel } = trendsAxisLabels(range, w);
      chart = (
        <TrendChart
          summary={summary}
          bars={bars}
          targetRatio={targetRatio}
          target={target}
          fromLabel={fromLabel}
          toLabel={toLabel}
          a11y={trendChartA11y(range, summary, target)}
          barHeight={wide ? 220 : undefined}
        />
      );
    }

    const statsWait = waitFor([totalsQuery, expensesQuery, breedsQuery], "stats");
    let stats: React.ReactNode = statsWait;
    if (!statsWait && summary && expensesQuery.data && birds !== null) {
      const values = trendStats(summary, expensesQuery.data, birds);
      stats = wide ? <StatTiles tiles={trendTiles(summary, values)} /> : <TrendStats {...values} />;
    }

    const ratesWait = waitFor([ratesQuery, breedsQuery], "eggs by breed");
    let rates: React.ReactNode = ratesWait;
    if (!ratesWait && ratesQuery.data && breeds) {
      rates = <BreedRates rows={breedRateRows(ratesQuery.data, breeds, w.days)} />;
    }

    if (!wide) {
      body = (
        <>
          {chart}
          {stats}
          {rates}
        </>
      );
    } else {
      const expenses = expensesQuery.data;
      const spending =
        waitFor([expensesQuery], "spending") ??
        (expenses ? (
          <SpendingCard
            rows={spendingRows(expenses)}
            total={`${formatMoney(
              expenses.reduce((sum, e) => sum + (Number.isFinite(e.total) ? e.total : 0), 0),
              { whole: true },
            )} total`}
          />
        ) : null);
      body = (
        <>
          {chart}
          {stats}
          <Columns>
            <Column basis={320}>{rates}</Column>
            <Column basis={320}>{spending}</Column>
          </Columns>
        </>
      );
    }
  }

  const hasFlock = !isLoading && !error && !!flockId && !!flock;
  const subtitle = hasFlock
    ? birds !== null
      ? `${flock.name} · ${birds} ${birds === 1 ? "hen" : "hens"}`
      : flock.name
    : null;

  const rangeControl = hasFlock ? (
    <SegmentedControl
      size="compact"
      accessibilityLabel="Range"
      options={TRENDS_RANGE_OPTIONS}
      value={range}
      onChange={setRange}
    />
  ) : undefined;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: inset.contentPaddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenColumn style={[styles.column, wide && styles.columnWide, { paddingTop: 28 + top }]}>
          {wide ? (
            <WideHeader
              title="Trends"
              subtitle={subtitle}
              onSubtitlePress={hasFlock ? onFlockPress : undefined}
              subtitleLabel={hasFlock && flock ? flock.name : undefined}
              actions={rangeControl}
            />
          ) : (
            <ScreenHeader
              title="Trends"
              subtitle={subtitle}
              onSubtitlePress={hasFlock ? onFlockPress : undefined}
              subtitleLabel={hasFlock && flock ? flock.name : undefined}
              right={rangeControl}
            />
          )}
          {body}
        </ScreenColumn>
      </ScrollView>
      <FlockSwitcherSheet
        ref={switcher}
        onOpenFlock={(id) => router.push(`/(app)/flocks/${id}`)}
        onAddFlock={() => setShowAddFlock(true)}
      />
      <AddFlockModal visible={showAddFlock} onClose={() => setShowAddFlock(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 14 },
  columnWide: { gap: 20 },
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
});
