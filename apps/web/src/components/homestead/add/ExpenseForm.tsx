"use client";

import { expenseCategoryOptions, refreshAfterExpense } from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import toast from "react-hot-toast";
import { emptyExpenseForm, expenseSubmission, type ExpenseFormState } from "../../../lib/screens/add-forms";
import type { SaveLock } from "../../../lib/screens/save-lock";
import { FOCUS_RING } from "../../shell/NavPill";
import { PrimaryButton } from "../ui/Buttons";
import { Chip } from "../ui/Chip";
import { useToday } from "../ui/useToday";

const MESSAGES = {
  amount: "Enter an amount.",
  date: "Pick a date on or before today.",
} as const;

type FieldKey = keyof typeof MESSAGES;

export function ExpenseForm({
  flockId,
  onSaved,
  saveLock,
}: {
  flockId: string;
  onSaved(): void;
  /** The dialog-wide lock: one save in flight across its forms. */
  saveLock: SaveLock;
}) {
  const id = useId();
  const router = useRouter();
  const utils = trpc.useUtils();
  const createExpense = trpc.expenses.createExpense.useMutation();
  const today = useToday();

  const [form, setForm] = useState<ExpenseFormState>(emptyExpenseForm);
  const [fieldError, setFieldError] = useState<FieldKey | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const update = (patch: Partial<ExpenseFormState>, clears?: FieldKey) => {
    setForm((f) => ({ ...f, ...patch }));
    if (clears && fieldError === clears) setFieldError(null);
    setSaveFailed(false);
  };

  const setBusy = (busy: boolean) => {
    inFlight.current = busy;
    setSaving(busy);
    if (!busy) saveLock.release();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current || !today) return;
    const result = expenseSubmission(form, flockId, today);
    if (!result.ok) {
      setFieldError(result.error);
      (result.error === "amount" ? amountRef : dateRef).current?.focus();
      return;
    }
    if (!saveLock.acquire()) return;
    setFieldError(null);
    setSaveFailed(false);
    setBusy(true);
    try {
      await createExpense.mutateAsync(result.input);
    } catch {
      setSaveFailed(true);
      setBusy(false);
      // The busy button was disabled, which drops focus; put it back.
      requestAnimationFrame(() => submitRef.current?.focus());
      return;
    }
    router.refresh();
    toast.success("Expense saved");
    setForm(emptyExpenseForm());
    setBusy(false);
    onSaved();
    void refreshAfterExpense(utils);
  }

  const amountId = `${id}-amount`;
  const memoId = `${id}-memo`;
  const dateId = `${id}-date`;
  const categoryLabelId = `${id}-category`;
  const errorId = (k: FieldKey) => `${id}-${k}-error`;

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-3.5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={amountId} className={FIELD_LABEL}>
          Amount
        </label>
        <div className="flex min-w-0 items-baseline gap-1 border-b-2 border-hs-primary font-display font-extrabold text-hs-primary">
          <span aria-hidden="true" className="shrink-0 text-[2rem]">
            $
          </span>
          <input
            ref={amountRef}
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            value={form.amountText}
            onChange={(e) => update({ amountText: e.target.value }, "amount")}
            aria-invalid={fieldError === "amount" || undefined}
            aria-describedby={fieldError === "amount" ? errorId("amount") : undefined}
            className={`min-h-[3.75rem] w-full min-w-0 rounded-sm bg-transparent p-0 font-display text-[3.25rem] font-extrabold tabular-nums text-hs-text ${FOCUS_RING}`}
          />
        </div>
        {fieldError === "amount" ? <FieldError id={errorId("amount")}>{MESSAGES.amount}</FieldError> : null}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div id={categoryLabelId} className={FIELD_LABEL}>
          Category
        </div>
        <div role="group" aria-labelledby={categoryLabelId} className="flex min-w-0 flex-wrap gap-2">
          {expenseCategoryOptions.map((c) => (
            <Chip
              key={c.value}
              label={c.label}
              selected={form.category === c.value}
              onClick={() => update({ category: c.value })}
            />
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={memoId} className={FIELD_LABEL}>
          What was it?
        </label>
        <input
          id={memoId}
          autoComplete="off"
          value={form.memo}
          onChange={(e) => update({ memo: e.target.value })}
          className={TEXT_INPUT}
        />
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
            max={today ?? undefined}
            value={form.date ?? today ?? ""}
            onChange={(e) => update({ date: e.target.value }, "date")}
            aria-invalid={fieldError === "date" || undefined}
            aria-describedby={fieldError === "date" ? errorId("date") : undefined}
            className={DATE_PILL}
          />
        </div>
        {fieldError === "date" ? <FieldError id={errorId("date")}>{MESSAGES.date}</FieldError> : null}
      </div>

      {saveFailed ? <FieldError>Couldn&apos;t save the expense. Try again.</FieldError> : null}

      <PrimaryButton ref={submitRef} type="submit" busy={saving} disabled={!today}>
        {saving ? "Saving…" : "Save expense"}
      </PrimaryButton>
    </form>
  );
}

/** A form label, 13 px accent. */
export const FIELD_LABEL = "min-w-0 text-[0.8125rem] font-semibold text-hs-text-accent";

/** A text field. */
export const TEXT_INPUT = `min-h-12 w-full min-w-0 rounded-[14px] border border-hs-border bg-hs-surface px-3.5 text-base text-hs-text placeholder:text-hs-text-muted ${FOCUS_RING}`;

/** An error under a field, or under the form when a save fails. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="min-w-0 text-sm font-medium text-hs-warm-text">
      {children}
    </p>
  );
}

/** A native date/time input shown as the muted pill. */
export const DATE_PILL = `min-h-11 min-w-0 rounded-full bg-hs-surface-muted px-3 text-sm font-semibold tabular-nums text-hs-primary ${FOCUS_RING}`;
