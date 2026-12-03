"use client";

import { useState } from "react";
import type { EditableTask } from "../../../lib/screens/add-forms";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { HsDialog } from "../ui/HsDialog";
import { Segmented } from "../ui/Segmented";
import { StateCard } from "../ui/StateCard";
import { ChoreForm } from "./ChoreForm";
import { ExpenseForm } from "./ExpenseForm";

export type AddSegment = "expense" | "chore";
export type AddMode = { kind: "add"; segment: AddSegment } | { kind: "edit"; task: EditableTask };

const SEGMENTS: { value: AddSegment; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "chore", label: "Chore" },
];

/**
 * "Add to {flock}" with Expense | Chore, or "Edit chore". Both add forms stay mounted while the
 * dialog is open (the inactive one hidden), so switching segment keeps each draft; closing the
 * dialog unmounts them, so the next opening starts fresh.
 */
export function AddDialog({
  open,
  mode,
  onOpenChange,
  returnFocusTo,
  onDeleted,
}: {
  open: boolean;
  mode: AddMode;
  onOpenChange(open: boolean): void;
  returnFocusTo(): HTMLElement | null;
  onDeleted(): void;
}) {
  const { current } = useCurrentFlock();
  const [segment, setSegment] = useState<AddSegment>(mode.kind === "add" ? mode.segment : "chore");
  const [saving, setSaving] = useState(false);
  const close = () => onOpenChange(false);

  const editing = mode.kind === "edit";
  const title = editing ? "Edit chore" : current ? `Add to ${current.name}` : "Add";

  return (
    <HsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      closeDisabled={saving}
      returnFocusTo={returnFocusTo}
    >
      {!current ? (
        <StateCard message="Add a flock first." action={{ label: "Go to flocks", href: "/app/flocks" }} />
      ) : editing ? (
        <ChoreForm
          flockId={current.id}
          task={mode.task}
          onSaved={close}
          onDeleted={onDeleted}
          onSavingChange={setSaving}
        />
      ) : (
        <>
          <Segmented<AddSegment>
            label="What to add"
            fill
            options={SEGMENTS}
            value={segment}
            onChange={setSegment}
          />
          <div hidden={segment !== "expense"}>
            <ExpenseForm flockId={current.id} onSaved={close} onSavingChange={setSaving} />
          </div>
          <div hidden={segment !== "chore"}>
            <ChoreForm flockId={current.id} onSaved={close} onSavingChange={setSaving} />
          </div>
        </>
      )}
    </HsDialog>
  );
}
