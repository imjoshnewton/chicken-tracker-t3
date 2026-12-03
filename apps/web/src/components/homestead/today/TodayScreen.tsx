"use client";

import {
  buildDailySeries,
  buildWeekChart,
  breedRateRows,
  choreToggleAction,
  choresForToday,
  dailyTarget,
  flockBirds,
  formatDateOnly,
  logStatus,
  prefillCount,
  refreshAfterLog,
  sevenDayAverage,
  totalsRangeFor,
  trendStats,
  trendsSummary,
  trendsWindow,
  weekPercent,
  withTodayTotal,
  type ChoreTask,
  type DateOnly,
  type DayRow,
  type JustLogged,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { todaySubtitle, todayTiles } from "../../../lib/screens/today";
import type { ShellFlock } from "../../../lib/shell/current-flock";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { useAddDialog } from "../add/AddDialogProvider";
import { OutlineButton } from "../ui/Buttons";
import { PageHeader } from "../ui/PageHeader";
import { StateCard } from "../ui/StateCard";
import { UndoToast } from "../ui/UndoToast";
import { useToday } from "../ui/useToday";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { BreedRatesCard } from "./BreedRatesCard";
import { useChoreCompletions } from "./ChoreCompletionsProvider";
import { ChoresCard } from "./ChoresCard";
import { EggHeroCard } from "./EggHeroCard";
import { LogDetailsDialog, type LoggedDetails } from "./LogDetailsDialog";
import { RangeTiles } from "./RangeTiles";
import { WeekCard } from "./WeekCard";

const TITLE_ID = "today-title";

const eggs = (n: number) => `${n} ${n === 1 ? "egg" : "eggs"}`;

/** Today at `/app`: log today's eggs, tick off chores, and the last 7 / 30 days at a glance. */
export function TodayScreen() {
  const today = useToday();
  const { current } = useCurrentFlock();

  if (today === null) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PlainTitle />
        <StateCard busy message="Loading today…" />
      </main>
    );
  }
  if (!current) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PlainTitle />
        <StateCard
          title="Add your first flock"
          message="Add a flock to start logging eggs and chores."
          action={{ label: "Add a flock", href: "/app/flocks" }}
        />
      </main>
    );
  }
  return <TodayForFlock today={today} flock={current} />;
}

/** The page's h1 while there is no flock heading to show. */
function PlainTitle() {
  return (
    <h1 id={TITLE_ID} data-page-title tabIndex={-1} className="sr-only">
      Today
    </h1>
  );
}

type Query = { isError: boolean; isFetching: boolean; data: unknown; refetch: () => Promise<unknown> };

/**
 * A card's state from the queries it needs: `null` once all have data (a failed background refresh
 * keeps the data shown), an error card with "Try again" when one failed, else a loading line.
 */
function waitFor(queries: Query[], what: string): ReactNode | null {
  const missing = queries.filter((q) => q.data === undefined);
  if (missing.length === 0) return null;
  const failed = missing.filter((q) => q.isError && !q.isFetching);
  if (failed.length > 0) {
    return (
      <StateCard
        message={`Couldn't load ${what}.`}
        action={{ label: "Try again", onClick: () => failed.forEach((q) => void q.refetch()) }}
      />
    );
  }
  return <StateCard busy message={`Loading ${what}…`} />;
}

type Draft = { key: string; count: number };

function TodayForFlock({ today, flock }: { today: DateOnly; flock: ShellFlock }) {
  const flockId = flock.id;
  const { openAdd, editChore } = useAddDialog();
  const utils = trpc.useUtils();

  // Hero and week card: the 8 days ending today.
  const totalsQuery = trpc.stats.getDailyTotals.useQuery(totalsRangeFor(flockId, today));
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId });
  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId, includeDeleted: true });
  // Right column: the last 30 days.
  const w = trendsWindow("30d", today);
  const rangeInput = { flockId, from: w.from, to: w.to };
  const rangeTotalsQuery = trpc.stats.getDailyTotals.useQuery(rangeInput);
  const expensesQuery = trpc.stats.getRangeExpenses.useQuery(rangeInput);
  const ratesQuery = trpc.stats.getBreedRates.useQuery(rangeInput);
  const createLog = trpc.logs.createLog.useMutation();

  const breeds = breedsQuery.data;
  const liveBreeds = useMemo(() => (breeds ? breeds.filter((b) => !b.deleted) : null), [breeds]);
  const target = liveBreeds ? dailyTarget(liveBreeds) : null;
  const birds = liveBreeds ? flockBirds(liveBreeds) : 0;

  const series = useMemo(
    () => (totalsQuery.data ? buildDailySeries(totalsQuery.data as DayRow[], today, 8) : null),
    [totalsQuery.data, today],
  );
  // A log the server confirmed but whose refresh failed: the hero keeps showing it as logged until a
  // later successful fetch of the daily totals (dataUpdatedAt past `at`) supersedes it.
  const [unrefreshed, setUnrefreshed] = useState<{ key: string; totalAfter: number; at: number } | null>(null);

  // The hero draft belongs to one flock and one day, filled once per key when that key's totals arrive.
  const key = `${flockId}|${today}`;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [justLogged, setJustLogged] = useState<JustLogged | null>(null);
  const [logging, setLogging] = useState(false);
  // The save in flight, if any. Each save holds its own token, so a finishing save never clears a newer one.
  const inFlight = useRef<object | null>(null);

  const todayRow = series?.[series.length - 1] ?? null;
  const held =
    unrefreshed && unrefreshed.key === key && totalsQuery.dataUpdatedAt <= unrefreshed.at ? unrefreshed : null;
  const todayTotal = Math.max(todayRow?.total ?? 0, held?.totalAfter ?? 0);
  const todayHasLogs = (todayRow?.hasLogs ?? false) || !!held;

  if (series && draft?.key !== key) {
    setDraft({ key, count: todayHasLogs ? 0 : prefillCount(series) });
    // A "Logged just now" from an earlier visit to this flock or day must not come back.
    setJustLogged(null);
  }
  const count = draft && draft.key === key ? draft.count : 0;

  const setCount = useCallback(
    (n: number) => {
      if (inFlight.current) return;
      setDraft({ key, count: Math.max(0, Math.min(999, Math.round(n))) });
      setJustLogged(null);
    },
    [key],
  );

  const status = logStatus({ flockId, today, todayTotal, todayHasLogs, count, justLogged });

  // Shared by the hero's Log button and the details dialog once the server has confirmed a log for `c`.
  const recordLogged = (c: LoggedDetails, refreshed: boolean) => {
    const totalAfter = c.totalBefore + c.count;
    const loggedKey = `${c.flockId}|${c.date}`;
    if (!refreshed) setUnrefreshed({ key: loggedKey, totalAfter, at: Date.now() });
    setJustLogged({ flockId: c.flockId, date: c.date, count: c.count, totalAfter });
    // The draft starts again from 0, so one + after "Logged 7 eggs" means "Add 1 more".
    setDraft((d) => (d && d.key === loggedKey ? { key: loggedKey, count: 0 } : d));
    if (!refreshed) toast.error("Saved. Couldn't refresh.");
  };

  const onLog = async () => {
    if (inFlight.current || !series || status.buttonDisabled) return;
    // The target is captured now; the result applies only to it.
    const captured = { flockId, date: today, count, totalBefore: todayTotal };
    const token = {};
    inFlight.current = token;
    setLogging(true);
    const finish = () => {
      if (inFlight.current === token) {
        inFlight.current = null;
        setLogging(false);
      }
    };
    try {
      await createLog.mutateAsync({ flockId: captured.flockId, date: captured.date, count: captured.count });
    } catch {
      toast.error("Couldn't log eggs. Try again.");
      finish();
      return;
    }
    // A fresh read of the day's totals; success shows as soon as it is done. The rest never rejects.
    const { refreshed, rest } = await refreshAfterLog(utils, captured.flockId, captured.date);
    recordLogged(captured, refreshed);
    finish();
    void rest;
  };

  // Log eggs with details.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsOpener = useRef<HTMLElement | null>(null);
  const dayTotal = (date: DateOnly) =>
    date === today ? todayTotal : (series?.find((r) => r.date === date)?.total ?? 0);
  const detailBreeds = useMemo(
    () => (liveBreeds ?? []).map((b) => ({ id: b.id, label: b.label })),
    [liveBreeds],
  );

  // Chores: a tick shows as done at once and commits after the 4 s undo window (ChoreCompletionsProvider).
  const { states: choreStates, controller: chores } = useChoreCompletions();
  const [undoFor, setUndoFor] = useState<{ id: string; title: string } | null>(null);
  const tasks = flockQuery.data?.tasks;
  const choreItems = useMemo(() => (tasks ? choresForToday(tasks, today) : []), [tasks, today]);

  const onToggleChore = (task: ChoreTask) => {
    const item = choreItems.find((i) => i.task.id === task.id);
    if (!item) return;
    const action = choreToggleAction(item, chores.state(task.id));
    if (action === "undo") {
      chores.undo(task.id);
      return;
    }
    if (action !== "tick") return;
    chores.tick({ id: task.id, flockId, recurrence: task.recurrence ?? "" });
    setUndoFor({ id: task.id, title: task.title });
  };

  const onOpenChore = (task: ChoreTask, opener: HTMLElement) => {
    // A pending completion would be overwritten by the form's `completed: false`.
    if (chores.state(task.id)) return;
    const full = tasks?.find((t) => t.id === task.id);
    if (!full) return;
    editChore(
      {
        id: full.id,
        title: full.title,
        description: full.description ?? "",
        dueDate: full.dueDate,
        recurrence: full.recurrence ?? "",
        status: full.status ?? "",
        completed: full.completed,
      },
      opener,
    );
  };

  const undoVisible = !!undoFor && choreStates[undoFor.id] === "undoable";

  // Week card: the same today values as the hero (saved or held total once logged, the draft before).
  const weekSeries = useMemo(
    () => (series ? withTodayTotal(series, todayTotal, todayHasLogs) : null),
    [series, todayTotal, todayHasLogs],
  );
  const weekBars = useMemo(
    () => (weekSeries && target !== null ? buildWeekChart(weekSeries, count, target) : null),
    [weekSeries, count, target],
  );
  const weekPct = weekSeries && target !== null ? weekPercent(weekSeries, target) : null;

  // Right column: the last 30 days.
  const rangeRows = rangeTotalsQuery.data as DayRow[] | undefined;
  const tiles = useMemo(
    () =>
      rangeRows && expensesQuery.data && liveBreeds
        ? todayTiles(
            trendStats(trendsSummary(rangeRows, trendsWindow("30d", today)), expensesQuery.data, flockBirds(liveBreeds)),
          )
        : null,
    [rangeRows, expensesQuery.data, liveBreeds, today],
  );
  const rateRows = useMemo(
    () => (ratesQuery.data && breeds ? breedRateRows(ratesQuery.data, breeds, w.days) : null),
    [ratesQuery.data, breeds, w.days],
  );

  const heroWait = waitFor([totalsQuery, breedsQuery], "today's eggs");
  const choresWait = waitFor([flockQuery], "chores");
  const weekWait = waitFor([totalsQuery, breedsQuery], "the last 7 days");
  const tilesWait = waitFor([rangeTotalsQuery, expensesQuery, breedsQuery], "the last 30 days");
  const ratesWait = waitFor([ratesQuery, breedsQuery], "eggs by breed");

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      <PageHeader
        id={TITLE_ID}
        subtitle={todaySubtitle(today, birds)}
        title={flock.name}
        actions={
          <>
            <OutlineButton onClick={(e) => openAdd("chore", e.currentTarget)}>Add chore</OutlineButton>
            <OutlineButton onClick={(e) => openAdd("expense", e.currentTarget)}>Add expense</OutlineButton>
          </>
        }
      />

      <div className="flex min-w-0 flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          {heroWait ??
            (series ? (
              <EggHeroCard
                count={count}
                onChange={setCount}
                status={status}
                readouts={{
                  yesterday: series[series.length - 2]?.total ?? 0,
                  average: sevenDayAverage(series),
                  target,
                }}
                onLog={() => void onLog()}
                logging={logging}
                onAddDetails={(e) => {
                  if (inFlight.current) return;
                  detailsOpener.current = e.currentTarget;
                  setDetailsOpen(true);
                }}
              />
            ) : null)}
          {choresWait ?? (
            <ChoresCard
              items={choreItems}
              states={choreStates}
              onToggle={onToggleChore}
              onOpen={onOpenChore}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-[1.5_1_440px] flex-col gap-5">
          {weekWait ?? (weekBars ? <WeekCard bars={weekBars} percent={weekPct} /> : null)}
          {tilesWait ?? (tiles ? <RangeTiles tiles={tiles} /> : null)}
          {ratesWait ?? (rateRows ? <BreedRatesCard rows={rateRows} flockHref={`/app/flocks/${flockId}`} /> : null)}
        </div>
      </div>

      <LogDetailsDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        flockId={flockId}
        initialCount={count}
        breeds={detailBreeds}
        today={today}
        dayTotal={dayTotal}
        returnFocusTo={() => detailsOpener.current}
        onLogged={(c, refreshed) => {
          if (c.date === today && c.flockId === flockId) {
            recordLogged(c, refreshed);
            return;
          }
          // A log for another day doesn't change today's hero; confirm it another way.
          toast.success(`Logged ${eggs(c.count)} for ${formatDateOnly(c.date, "EEE, MMM d")}`);
          if (!refreshed) toast.error("Saved. Couldn't refresh.");
        }}
      />
      <UndoToast
        visible={undoVisible}
        message={undoFor ? `${undoFor.title} done` : ""}
        onUndo={() => {
          if (undoFor) chores.undo(undoFor.id);
        }}
      />
    </main>
  );
}
