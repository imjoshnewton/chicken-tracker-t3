"use client";

import {
  flockStripItems,
  seasonNote,
  seasonalTarget,
  monthOfDateOnly,
  summaryLinkView,
  taskRowView,
  trendsWindow,
  type DateOnly,
  type FlockBreed,
} from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { choreSchedule, flockAbout, flockBreedTable, summaryHref } from "../../../lib/screens/flock";
import { isNotFound, retryUnlessNotFound as retry } from "../../../lib/screens/query-errors";
import { FOCUS_RING } from "../../shell/NavPill";
import { useAddDialog } from "../add/AddDialogProvider";
import { useChoreCompletions } from "../today/ChoreCompletionsProvider";
import { OUTLINE_PILL, OutlineButton } from "../ui/Buttons";
import { Card } from "../ui/Card";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { PageHeader } from "../ui/PageHeader";
import { StateCard } from "../ui/StateCard";
import { latitudeWaitable, useFlockLatitude } from "../ui/useFlockLatitude";
import { useToday } from "../ui/useToday";
import { waitFor } from "../ui/waitFor";
import { BreedDialog } from "./BreedDialog";
import { BreedsTable, type RatesState } from "./BreedsTable";
import { EditFlockDialog } from "./EditFlockDialog";
import { FlockPhoto } from "./FlockPhoto";
import { FlockStrip } from "./FlockStrip";
import { RecurringChoresCard } from "./RecurringChoresCard";

const TITLE_ID = "flock-title";

/** Flock at `/app/flocks/[flockId]`: photo, birds / breeds / target, about, the breeds table and recurring chores. */
export function FlockScreen({ flockId, userId }: { flockId: string; userId: string }) {
  const today = useToday();
  if (today === null) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PageHeader id={TITLE_ID} title="Flock" />
        <StateCard busy message="Loading flock…" />
      </main>
    );
  }
  return <FlockForDay flockId={flockId} userId={userId} today={today} />;
}

function FlockForDay({ flockId, userId, today }: { flockId: string; userId: string; today: DateOnly }) {
  const w = trendsWindow("30d", today);
  const month = monthOfDateOnly(today);
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId }, { retry });
  const ratesQuery = trpc.stats.getBreedRates.useQuery({ flockId, from: w.from, to: w.to }, { retry });
  const flock = flockQuery.data;
  const latitude = useFlockLatitude(flockId);

  const { openAdd, editChore } = useAddDialog();
  const { states: choreStates, controller: chores } = useChoreCompletions();

  // Edit flock (from the header or the photo placeholder).
  const [editOpen, setEditOpen] = useState(false);
  const editOpener = useRef<HTMLElement | null>(null);
  const openEdit = (opener: HTMLElement) => {
    editOpener.current = opener;
    setEditOpen(true);
  };

  // Add or edit breed. Closing keeps the breed, so the dialog doesn't switch to "Add breed" while it closes.
  const [breedDialog, setBreedDialog] = useState<{ open: boolean; breed: FlockBreed | null }>({
    open: false,
    breed: null,
  });
  const breedOpener = useRef<HTMLElement | null>(null);
  const addBreedRef = useRef<HTMLButtonElement>(null);
  const openBreed = (breed: FlockBreed | null, opener: HTMLElement) => {
    breedOpener.current = opener;
    setBreedDialog({ open: true, breed });
  };

  const breeds: FlockBreed[] | undefined = flock?.breeds;
  const tasks = flock?.tasks;
  const ratesState: RatesState =
    ratesQuery.data !== undefined ? "ready" : ratesQuery.isError && !ratesQuery.isFetching ? "failed" : "loading";
  const breedRows = useMemo(
    () => (breeds ? flockBreedTable(breeds, ratesQuery.data ?? null, w.days) : null),
    [breeds, ratesQuery.data, w.days],
  );
  const stripItems = useMemo(
    () => (breeds && latitude !== null ? flockStripItems(breeds, today, latitude) : null),
    [breeds, today, latitude],
  );
  const targetToday =
    breeds && latitude !== null ? seasonalTarget(breeds.filter((b) => !b.deleted), today, latitude) : 0;
  const note = latitude !== null && targetToday > 0 ? seasonNote(today, latitude) : null;
  // Not memoised: "today" / "tomorrow" follow the clock on every render (and `today` re-renders at midnight).
  const choreRows = tasks ? choreSchedule(tasks.map((t) => ({ ...t, completed: !!t.completed })), new Date()) : null;

  if (isNotFound(flockQuery.error)) {
    return (
      <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
        <PageHeader id={TITLE_ID} title="Flock" />
        <StateCard message="This flock isn't available." action={{ label: "Go to Today", href: "/app" }} />
      </main>
    );
  }

  const summary = summaryLinkView(month, null);
  const taskById = (id: string) => tasks?.find((t) => t.id === id);

  const onOpenChore = (id: string, opener: HTMLElement) => {
    // Checked against the controller now, not the rendered row: a pending completion would be overwritten.
    const task = taskById(id);
    if (!task || !taskRowView(task, chores.state(id)).editable) return;
    editChore(
      {
        id: task.id,
        title: task.title,
        description: task.description ?? "",
        dueDate: task.dueDate,
        recurrence: task.recurrence ?? "",
        status: task.status ?? "",
        completed: task.completed,
      },
      opener,
    );
  };

  // One page-level loading or error card until the flock is there; every card below needs it.
  const flockWait = flock ? waitFor([latitudeWaitable(latitude)], "this flock") : waitFor([flockQuery], "this flock");
  const about = flock ? flockAbout({ description: flock.description, type: flock.type }) : null;

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      <PageHeader
        id={TITLE_ID}
        subtitle="Flock"
        title={flock?.name ?? "Flock"}
        actions={
          <>
            {flock ? <OutlineButton onClick={(e) => openEdit(e.currentTarget)}>Edit flock</OutlineButton> : null}
            <Link href={summaryHref(flockId, month)} className={`${OUTLINE_PILL} ${FOCUS_RING}`}>
              {summary.title}
            </Link>
          </>
        }
      />

      {flockWait ??
        (flock && about && stripItems && breedRows && choreRows ? (
          <div className="flex min-w-0 flex-wrap items-start gap-5">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
              <FlockPhoto url={flock.imageUrl} name={flock.name} onAdd={openEdit} />
              <FlockStrip items={stripItems} note={note} />
              <Card title="About">
                <div className="flex min-w-0 flex-col gap-1.5">
                  {about.description ? (
                    <p className="min-w-0 break-words text-[0.9375rem] leading-[1.375rem]">{about.description}</p>
                  ) : (
                    <p className="min-w-0 text-[0.9375rem] leading-[1.375rem] text-hs-text-muted">No description yet.</p>
                  )}
                  {about.typeLabel ? (
                    <p className="min-w-0 text-[0.8125rem] text-hs-text-muted">{about.typeLabel}</p>
                  ) : null}
                </div>
              </Card>
            </div>

            <div className="flex min-w-0 flex-[1.6_1_460px] flex-col gap-5">
              <BreedsTable
                ref={addBreedRef}
                rows={breedRows}
                ratesState={ratesState}
                onAdd={(opener) => openBreed(null, opener)}
                onEdit={(row, opener) => openBreed(row.breed, opener)}
                onRetryRates={() => void ratesQuery.refetch()}
              />
              <RecurringChoresCard
                rows={choreRows}
                onAdd={(opener) => openAdd("chore", opener)}
                onOpen={onOpenChore}
                isEditable={(id) => {
                  const task = taskById(id);
                  return !!task && taskRowView(task, choreStates[id]).editable;
                }}
              />
            </div>
          </div>
        ) : null)}

      {flock ? (
        <EditFlockDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          flock={{
            id: flock.id,
            name: flock.name,
            description: flock.description,
            type: flock.type,
            imageUrl: flock.imageUrl,
          }}
          userId={userId}
          returnFocusTo={() => editOpener.current}
        />
      ) : null}
      <BreedDialog
        open={breedDialog.open}
        onOpenChange={(open) => setBreedDialog((d) => ({ ...d, open }))}
        flockId={flockId}
        userId={userId}
        breed={breedDialog.breed}
        returnFocusTo={() => breedOpener.current}
        focusAfterDelete={() => addBreedRef.current}
      />
    </main>
  );
}
