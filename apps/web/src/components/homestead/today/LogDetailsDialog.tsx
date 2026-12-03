"use client";

import { compareDateOnly, isDateOnly, refreshAfterLog, type DateOnly } from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useId, useRef, useState, type FormEvent } from "react";
import { LuMinus, LuPlus } from "react-icons/lu";
import { parseHeroCount } from "../../../lib/screens/today";
import { FOCUS_RING } from "../../shell/NavPill";
import { DATE_PILL, FIELD_LABEL, FieldError, TEXT_INPUT } from "../add/ExpenseForm";
import { IconButton, PrimaryButton } from "../ui/Buttons";
import { Chip } from "../ui/Chip";
import { HsDialog } from "../ui/HsDialog";

export type LoggedDetails = { flockId: string; date: DateOnly; count: number; totalBefore: number };
export type DetailBreed = { id: string; label: string };

const MAX_COUNT = 999;
const clampCount = (n: number) => Math.max(0, Math.min(MAX_COUNT, Math.round(n)));
const eggs = (n: number) => `${n} ${n === 1 ? "egg" : "eggs"}`;

/** "Log eggs" with a date, an optional breed and notes. Opened from the hero's "Add details". */
export function LogDetailsDialog({
  open,
  onOpenChange,
  flockId,
  initialCount,
  breeds,
  today,
  dayTotal,
  onLogged,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  flockId: string;
  initialCount: number;
  /** Breeds that can be picked (not deleted). */
  breeds: DetailBreed[];
  today: DateOnly;
  /** The day's saved total before this log, so the hero can tell when the refreshed totals include it. */
  dayTotal(date: DateOnly): number;
  /** `refreshed` is false when the day's totals couldn't be re-read after the server confirmed the log. */
  onLogged(c: LoggedDetails, refreshed: boolean): void;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const [saving, setSaving] = useState(false);
  return (
    <HsDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Log eggs"
      closeDisabled={saving}
      returnFocusTo={returnFocusTo}
    >
      {/* The content unmounts on close, so every opening starts a fresh draft. */}
      <LogDetailsForm
        flockId={flockId}
        initialCount={initialCount}
        breeds={breeds}
        today={today}
        dayTotal={dayTotal}
        onSavingChange={setSaving}
        onDone={(c, refreshed) => {
          onLogged(c, refreshed);
          onOpenChange(false);
        }}
      />
    </HsDialog>
  );
}

function LogDetailsForm({
  flockId,
  initialCount,
  breeds,
  today,
  dayTotal,
  onSavingChange,
  onDone,
}: {
  flockId: string;
  initialCount: number;
  breeds: DetailBreed[];
  today: DateOnly;
  dayTotal(date: DateOnly): number;
  onSavingChange(saving: boolean): void;
  onDone(c: LoggedDetails, refreshed: boolean): void;
}) {
  const id = useId();
  const utils = trpc.useUtils();
  const createLog = trpc.logs.createLog.useMutation();

  const [count, setCount] = useState(() => clampCount(initialCount));
  const [date, setDate] = useState<string>(today);
  const [breedId, setBreedId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [dateError, setDateError] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const setBusy = (busy: boolean) => {
    inFlight.current = busy;
    setSaving(busy);
    onSavingChange(busy);
  };

  const changeCount = (n: number) => {
    if (inFlight.current) return;
    setCount(clampCount(n));
    setFailed(false);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    if (!isDateOnly(date) || compareDateOnly(date, today) > 0) {
      setDateError(true);
      dateRef.current?.focus();
      return;
    }
    // The target is captured now; the result applies only to it.
    const captured = {
      flockId,
      date: date as DateOnly,
      count,
      breedId: breedId && breeds.some((b) => b.id === breedId) ? breedId : null,
      notes: notes.trim(),
      totalBefore: dayTotal(date as DateOnly),
    };
    setDateError(false);
    setFailed(false);
    setBusy(true);
    try {
      await createLog.mutateAsync({
        flockId: captured.flockId,
        date: captured.date,
        count: captured.count,
        ...(captured.breedId ? { breedId: captured.breedId } : {}),
        ...(captured.notes ? { notes: captured.notes } : {}),
      });
    } catch {
      setFailed(true);
      setBusy(false);
      // The busy button was disabled, which drops focus; put it back.
      requestAnimationFrame(() => submitRef.current?.focus());
      return;
    }
    const { refreshed, rest } = await refreshAfterLog(utils, captured.flockId, captured.date);
    setBusy(false);
    onDone(
      { flockId: captured.flockId, date: captured.date, count: captured.count, totalBefore: captured.totalBefore },
      refreshed,
    );
    void rest;
  }

  const countId = `${id}-count`;
  const dateId = `${id}-date`;
  const notesId = `${id}-notes`;
  const breedLabelId = `${id}-breed`;
  const dateErrorId = `${id}-date-error`;

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-3.5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={countId} className={FIELD_LABEL}>
          Eggs
        </label>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <IconButton
            label="One fewer egg"
            disabled={count <= 0}
            onClick={() => changeCount(count - 1)}
            className="border border-hs-border bg-hs-surface text-hs-primary"
          >
            <LuMinus aria-hidden="true" size={20} />
          </IconButton>
          <input
            id={countId}
            inputMode="numeric"
            autoComplete="off"
            value={String(count)}
            readOnly={saving}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const n = parseHeroCount(e.target.value);
              if (n !== null) changeCount(n);
            }}
            className={`min-h-[3.75rem] min-w-0 flex-1 rounded-2xl bg-transparent p-0 text-center font-display text-[3.25rem] font-extrabold tabular-nums text-hs-text ${FOCUS_RING}`}
          />
          <IconButton
            label="One more egg"
            disabled={count >= MAX_COUNT}
            onClick={() => changeCount(count + 1)}
            className="border border-hs-border bg-hs-surface text-hs-primary"
          >
            <LuPlus aria-hidden="true" size={20} />
          </IconButton>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex min-h-12 min-w-0 flex-wrap items-center justify-between gap-2 rounded-[14px] border border-hs-border bg-hs-surface py-1 pl-3.5 pr-1.5">
          <label htmlFor={dateId} className="min-w-0 text-[0.9375rem] font-medium text-hs-text">
            Date
          </label>
          <input
            ref={dateRef}
            id={dateId}
            type="date"
            max={today}
            value={date}
            readOnly={saving}
            onChange={(e) => {
              setDate(e.target.value);
              setDateError(false);
              setFailed(false);
            }}
            aria-invalid={dateError || undefined}
            aria-describedby={dateError ? dateErrorId : undefined}
            className={DATE_PILL}
          />
        </div>
        {dateError ? <FieldError id={dateErrorId}>Pick a date on or before today.</FieldError> : null}
      </div>

      {breeds.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-1.5">
          <div id={breedLabelId} className={FIELD_LABEL}>
            Breed (optional)
          </div>
          <div role="group" aria-labelledby={breedLabelId} className="flex min-w-0 flex-wrap gap-2">
            {breeds.map((b) => (
              <Chip
                key={b.id}
                label={b.label}
                selected={breedId === b.id}
                onClick={() => {
                  if (inFlight.current) return;
                  setBreedId((cur) => (cur === b.id ? null : b.id));
                }}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={notesId} className={FIELD_LABEL}>
          Notes
        </label>
        <input
          id={notesId}
          autoComplete="off"
          placeholder="Optional"
          value={notes}
          readOnly={saving}
          onChange={(e) => setNotes(e.target.value)}
          className={TEXT_INPUT}
        />
      </div>

      {failed ? <FieldError>Couldn&apos;t log eggs. Try again.</FieldError> : null}

      <PrimaryButton ref={submitRef} type="submit" busy={saving}>
        {`Log ${eggs(count)}`}
      </PrimaryButton>
    </form>
  );
}
