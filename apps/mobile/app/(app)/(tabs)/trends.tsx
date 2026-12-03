import { dailyTarget, flockBirds, type DateOnly } from "@flocknerd/shared";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../../../components/AddFlockModal";
import { FlockSwitcherSheet } from "../../../components/sheets/FlockSwitcherSheet";
import { BreedRates } from "../../../components/trends/BreedRates";
import { TrendChart } from "../../../components/trends/TrendChart";
import { TrendStats } from "../../../components/trends/TrendStats";
import {
  ScreenColumn,
  ScreenHeader,
  SegmentedControl,
  StateCard,
  useTabBarInset,
  type SheetHandle,
} from "../../../components/ui";
import { useTodayOnFocus } from "../../../hooks/useToday";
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
import { useCurrentFlock } from "../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../providers/ThemeProvider";

export default function TrendsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const inset = useTabBarInset();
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
  const target = liveBreeds ? dailyTarget(liveBreeds) : null;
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
      await Promise.all([totalsQuery.refetch(), expensesQuery.refetch(), ratesQuery.refetch(), breedsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const onFlockPress = () => {
    if (flocks.length > 1) switcher.current?.present();
    else if (flockId) router.push(`/(app)/flocks/${flockId}`);
  };

  /**
   * A card's state from the queries it needs: null once all have data (a failed background refresh keeps the
   * data shown, as on Today), else an error card when one has failed and isn't retrying, else a loading card.
   */
  const waitFor = (
    queries: { isError: boolean; isFetching: boolean; data: unknown; refetch: () => Promise<unknown> }[],
    what: string,
  ): React.ReactNode | null => {
    const missing = queries.filter((q) => q.data === undefined);
    if (missing.length === 0) return null;
    const failed = missing.filter((q) => q.isError && !q.isFetching);
    if (failed.length > 0) {
      return (
        <StateCard
          message={`Couldn't load ${what}.`}
          actionLabel="Try again"
          onAction={() => failed.forEach((q) => void q.refetch())}
        />
      );
    }
    return <StateCard message={`Loading ${what}`} loading />;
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
    const chartWait = waitFor([totalsQuery, breedsQuery], "eggs");
    let chart: React.ReactNode = chartWait;
    if (!chartWait && totals && summary) {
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
        />
      );
    }

    const statsWait = waitFor([totalsQuery, expensesQuery, breedsQuery], "stats");
    let stats: React.ReactNode = statsWait;
    if (!statsWait && summary && expensesQuery.data && birds !== null) {
      stats = <TrendStats {...trendStats(summary, expensesQuery.data, birds)} />;
    }

    const ratesWait = waitFor([ratesQuery, breedsQuery], "eggs by breed");
    let rates: React.ReactNode = ratesWait;
    if (!ratesWait && ratesQuery.data && breeds) {
      rates = <BreedRates rows={breedRateRows(ratesQuery.data, breeds, w.days)} />;
    }

    body = (
      <>
        {chart}
        {stats}
        {rates}
      </>
    );
  }

  const hasFlock = !isLoading && !error && !!flockId && !!flock;
  const subtitle = hasFlock
    ? birds !== null
      ? `${flock.name} · ${birds} ${birds === 1 ? "hen" : "hens"}`
      : flock.name
    : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: inset.contentPaddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenColumn style={[styles.column, { paddingTop: 28 + top }]}>
          <ScreenHeader
            title="Trends"
            subtitle={subtitle}
            onSubtitlePress={hasFlock ? onFlockPress : undefined}
            subtitleLabel={hasFlock && flock ? flock.name : undefined}
            right={
              hasFlock ? (
                <SegmentedControl
                  size="compact"
                  accessibilityLabel="Range"
                  options={TRENDS_RANGE_OPTIONS}
                  value={range}
                  onChange={setRange}
                />
              ) : undefined
            }
          />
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
  center: { paddingVertical: 48, alignItems: "center", justifyContent: "center" },
});
