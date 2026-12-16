"use client";

import {
  createDeleteRunner,
  entryKey,
  feedStep,
  hiddenFor,
  hideDeleted,
  initialFeedState,
  mergeHistory,
  monthStrip,
  noHiddenDeletes,
  refreshAfterExpense,
  refreshAfterLog,
  withoutHidden,
  type DateOnly,
  type FeedEvent,
  type FeedSnapshot,
  type FeedState,
  type HiddenDeletes,
  type HistoryEgg,
  type HistoryExpense,
  type HistoryFilter,
  type PageSnapshot,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import toast from "react-hot-toast";
import { historyEmptyMessage, historyTableRow, monthStripCells } from "../../../lib/screens/history";
import { isAlreadyDeleted, snapshotOf } from "../../../lib/screens/history-query";
import type { ShellFlock } from "../../../lib/shell/current-flock";
import { FOCUS_RING } from "../../shell/NavPill";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { OUTLINE_PILL, OutlineButton } from "../ui/Buttons";
import { Card } from "../ui/Card";
import { PageHeader } from "../ui/PageHeader";
import { Segmented } from "../ui/Segmented";
import { StateCard } from "../ui/StateCard";
import { useToday } from "../ui/useToday";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { HistoryTable } from "./HistoryTable";
import { MonthStrip } from "./MonthStrip";
import { SkeletonSection } from "../ui/Skeleton";
import { HistorySkeleton, HistoryTableSkeleton } from "./HistorySkeleton";

const TITLE_ID = "history-title";

const FILTER_OPTIONS: { value: HistoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "eggs", label: "Eggs" },
  { value: "expenses", label: "Expenses" },
];

/** History at `/app/history`: the current flock's egg logs and expenses, newest first. */
export function HistoryScreen() {
  const today = useToday();
  const { current } = useCurrentFlock();
  // Confirmed deletes, per flock; kept here so a flock switch (which remounts the list) never drops them.
  const [hidden, setHidden] = useState<HiddenDeletes>(noHiddenDeletes);

  if (today === null) {
    return (
      <HistorySkeleton heading={{ id: TITLE_ID, text: "History" }} />
    );
  }
  if (!current) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PageHeader id={TITLE_ID} title="History" />
        <StateCard
          title="Add your first flock"
          message="Add a flock to keep a history of its eggs and expenses."
          action={{ label: "Add a flock", href: "/app/flocks" }}
        />
      </main>
    );
  }
  // A new flock starts from nothing: the previous flock's rows and paging are never kept on screen.
  return <HistoryForFlock key={current.id} today={today} flock={current} hidden={hidden} setHidden={setHidden} />;
}

/** A source is finished once its first page loaded and the server has no next page. */
const exhausted = (p: PageSnapshot) => p.pages > 0 && !p.hasNextPage;
/** A first page that failed: there is nothing to page from, so it is refetched instead. */
const firstPageFailed = (p: PageSnapshot) => p.pages === 0 && p.isError;
/** A source can page further: it has a first page and a next one. */
const hasMore = (p: PageSnapshot) => p.pages > 0 && p.hasNextPage;

/** What a delete acts on, captured when the row is confirmed. */
type DeleteTarget = { key: string; kind: "egg" | "expense"; id: string; flockId: string; date: DateOnly };

function HistoryForFlock({
  today,
  flock,
  hidden,
  setHidden,
}: {
  today: DateOnly;
  flock: ShellFlock;
  hidden: HiddenDeletes;
  setHidden: Dispatch<SetStateAction<HiddenDeletes>>;
}) {
  const flockId = flock.id;
  const utils = trpc.useUtils();
  const [filter, setFilter] = useState<HistoryFilter>("all");

  // ---------- pages ----------

  const input = { flockId };
  const logs = trpc.logs.getFlockLogPage.useInfiniteQuery(input, {
    initialCursor: 0,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const expenses = trpc.expenses.getFlockExpensePage.useInfiniteQuery(input, {
    initialCursor: 0,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });

  const eggItems = useMemo(
    () => (logs.data?.pages ?? []).flatMap((p) => p.items as HistoryEgg[]),
    [logs.data],
  );
  const expenseItems = useMemo(
    () => (expenses.data?.pages ?? []).flatMap((p) => p.items as HistoryExpense[]),
    [expenses.data],
  );

  const eggsSnap = snapshotOf(logs);
  const expensesSnap = snapshotOf(expenses);

  // Merge on the raw pages: coverage needs each source's real last loaded row.
  const eggsDone = exhausted(eggsSnap);
  const expensesDone = exhausted(expensesSnap);
  const merged = useMemo(
    () =>
      mergeHistory(
        { items: eggItems, exhausted: eggsDone },
        { items: expenseItems, exhausted: expensesDone },
        filter,
      ),
    [eggItems, expenseItems, eggsDone, expensesDone, filter],
  );
  const shown = useMemo(() => withoutHidden(merged.shown, hiddenFor(hidden, flockId)), [merged, hidden, flockId]);

  // ---------- paging: every snapshot change goes through feedStep ----------

  const key = `${flockId}|${filter}`;
  const snapshot: FeedSnapshot = { eggs: eggsSnap, expenses: expensesSnap, shown: merged.shown.length, needs: merged.needs };
  const latest = useRef({ key, snapshot, logs, expenses, filter });
  latest.current = { key, snapshot, logs, expenses, filter };

  const feed = useRef<FeedState>(initialFeedState(key));
  /**
   * Set when this screen has just called `fetchNextPage()`: the snapshot from the last render predates that
   * call (it can still carry an old next-page error), so events wait for the render that reports the fetch.
   */
  const awaitingRender = useRef(false);
  const [stalled, setStalled] = useState(false);

  const dispatch = useCallback((type: FeedEvent["type"], ok?: boolean) => {
    if (awaitingRender.current) return;
    const cur = latest.current;
    const { state, fetch } = feedStep(feed.current, { type, key: cur.key, snapshot: cur.snapshot, ok });
    feed.current = state;
    setStalled(state.stalled);
    if (fetch) {
      awaitingRender.current = true;
      const q = fetch === "eggs" ? cur.logs : cur.expenses;
      // Also cleared here in case the fetch is cancelled before a render reports it.
      void q
        .fetchNextPage()
        .catch(() => {})
        .finally(() => {
          awaitingRender.current = false;
        });
    }
  }, []);

  const signature = JSON.stringify(snapshot) + key;
  useEffect(() => {
    awaitingRender.current = false;
    dispatch("observe");
  }, [signature, dispatch]);

  const retry = useCallback(() => {
    const cur = latest.current;
    if (firstPageFailed(cur.snapshot.eggs) && cur.filter !== "expenses") void cur.logs.refetch();
    if (firstPageFailed(cur.snapshot.expenses) && cur.filter !== "eggs") void cur.expenses.refetch();
    dispatch("retry");
  }, [dispatch]);

  // ---------- this month ----------

  const month = monthStrip(today);
  const monthInput = { flockId, from: month.from, to: month.to };
  const monthTotals = trpc.stats.getDailyTotals.useQuery(monthInput);
  const monthExpenses = trpc.stats.getRangeExpenses.useQuery(monthInput);
  const cells = useMemo(
    () => monthStripCells(today, monthTotals.data as { date: DateOnly; total: number }[] | undefined, monthExpenses.data),
    [today, monthTotals.data, monthExpenses.data],
  );
  const monthFailed = [monthTotals, monthExpenses].filter((q) => q.data === undefined && q.isError && !q.isFetching);

  // ---------- rows ----------

  const breedsQuery = trpc.flocks.getFlockBreeds.useQuery({ flockId, includeDeleted: true });
  const breeds = breedsQuery.data;
  const rows = useMemo(() => (breeds ? shown.map((e) => historyTableRow(e, breeds)) : []), [shown, breeds]);
  const targets = useMemo(() => {
    const m = new Map<string, DeleteTarget>();
    for (const e of shown) m.set(entryKey(e), { key: entryKey(e), kind: e.kind, id: e.id, flockId, date: e.date });
    return m;
  }, [shown, flockId]);

  // ---------- deletes ----------

  const deleteLog = trpc.logs.deleteLog.useMutation();
  const deleteExpense = trpc.expenses.deleteExpense.useMutation();
  const deps = useRef({ deleteLog, deleteExpense, utils, setHidden, dispatch });
  deps.current = { deleteLog, deleteExpense, utils, setHidden, dispatch };
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(() => new Set());

  // One runner for the life of the list: its in-flight set is the synchronous double-click guard.
  const runner = useRef<ReturnType<typeof createDeleteRunner<DeleteTarget>> | null>(null);
  if (!runner.current) {
    runner.current = createDeleteRunner<DeleteTarget>({
      send: (t) => {
        const d = deps.current;
        const sent =
          t.kind === "egg" ? d.deleteLog.mutateAsync({ id: t.id }) : d.deleteExpense.mutateAsync({ id: t.id });
        // Already gone (a retry of a delete that had succeeded, or removed elsewhere): the delete is confirmed.
        return sent.catch((err: unknown) => {
          if (!isAlreadyDeleted(err)) throw err;
        });
      },
      beginSave: () => () => {},
      onConfirmed: (t) => deps.current.setHidden((h) => hideDeleted(h, t.flockId, t.key)),
      refresh: async (t) => {
        const u = deps.current.utils;
        if (t.kind === "egg") await refreshAfterLog(u, t.flockId, t.date).then((r) => r.rest);
        else await refreshAfterExpense(u);
        // Both page queries were refetched: a stalled feed may page again.
        const cur = latest.current;
        const ok =
          (cur.filter === "expenses" || !cur.logs.isError) && (cur.filter === "eggs" || !cur.expenses.isError);
        deps.current.dispatch("refreshed", ok);
      },
      onError: () => toast.error("Couldn't delete it. Try again."),
    });
  }

  const onDelete = async (k: string) => {
    const t = targets.get(k);
    const r = runner.current!;
    if (!t || r.inFlight(k)) return;
    const running = r.run(t);
    setDeleting((s) => new Set(s).add(k));
    try {
      await running;
    } finally {
      setDeleting((s) => {
        const next = new Set(s);
        next.delete(k);
        return next;
      });
    }
  };

  // ---------- status ----------

  const eggsFailed = filter !== "expenses" && firstPageFailed(eggsSnap);
  const expensesFailed = filter !== "eggs" && firstPageFailed(expensesSnap);
  const error = eggsFailed || expensesFailed || stalled;
  const loadingRows = !error && merged.shown.length === 0 && merged.needs !== null;
  const breedsFailed = breeds === undefined && breedsQuery.isError && !breedsQuery.isFetching;
  const more = (filter !== "expenses" && hasMore(eggsSnap)) || (filter !== "eggs" && hasMore(expensesSnap));
  const loadingMore =
    (filter !== "expenses" && logs.isFetchingNextPage) || (filter !== "eggs" && expenses.isFetchingNextPage);

  let table: ReactNode;
  if (rows.length === 0 && error) {
    table = (
      <StateCard message="Couldn't load your history." action={{ label: "Try again", onClick: retry }} />
    );
  } else if (breedsFailed) {
    table = (
      <StateCard
        message="Couldn't load your history."
        action={{ label: "Try again", onClick: () => void breedsQuery.refetch() }}
      />
    );
  } else if (loadingRows || breeds === undefined) {
    table = (
      <SkeletonSection label="Loading history…">
        <HistoryTableSkeleton />
      </SkeletonSection>
    );
  } else if (rows.length === 0 && !more) {
    table = (
      <Card>
        <div className="flex min-w-0 flex-col items-start gap-3.5">
          <p className="min-w-0 text-[0.9375rem] text-hs-text-accent">{historyEmptyMessage(filter)}</p>
          {filter !== "expenses" ? (
            <Link href="/app" className={`${OUTLINE_PILL} ${FOCUS_RING}`}>
              Log today&apos;s eggs
            </Link>
          ) : null}
        </div>
      </Card>
    );
  } else {
    table = (
      <>
        {rows.length > 0 ? (
          <HistoryTable rows={rows} onDelete={(k) => void onDelete(k)} busy={(k) => deleting.has(k)} />
        ) : null}
        {error ? (
          <div className="flex min-w-0 justify-center">
            <OutlineButton onClick={retry}>Couldn&apos;t load more. Try again.</OutlineButton>
          </div>
        ) : more ? (
          <div className="flex min-w-0 justify-center">
            <OutlineButton aria-busy={loadingMore || undefined} onClick={() => dispatch("endReached")}>
              Show earlier entries
            </OutlineButton>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      <PageHeader
        id={TITLE_ID}
        subtitle={
          <span className="block min-w-0 truncate" title={flock.name}>
            {flock.name}
          </span>
        }
        title="History"
        actions={<Segmented<HistoryFilter> label="Show" options={FILTER_OPTIONS} value={filter} onChange={setFilter} />}
      />

      {monthFailed.length > 0 ? (
        <StateCard
          message={`Couldn't load ${month.label}.`}
          action={{ label: "Try again", onClick: () => monthFailed.forEach((q) => void q.refetch()) }}
        />
      ) : (
        <MonthStrip cells={cells} />
      )}

      {table}
    </main>
  );
}
