"use client";

import { useRef, useState } from "react";
import type { EditableTask } from "../../../lib/screens/add-forms";
import {
  acquireSave,
  canSwitchSegment,
  releaseSave,
  type SaveHolder,
  type SaveLock,
} from "../../../lib/screens/save-lock";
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
 * dialog unmounts them, so the next opening starts fresh. One save runs at a time across them: while it is in
 * flight the segment can't switch, the other form can't submit, and the dialog can't close.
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
  const holder = useRef<SaveHolder<AddSegment>>(null);
  const [saving, setSaving] = useState(false);
  const close = () => onOpenChange(false);
  const lockFor = (who: AddSegment): SaveLock => ({
    acquire() {
      const r = acquireSave(holder.current, who);
      holder.current = r.holder;
      if (r.ok) setSaving(true);
      return r.ok;
    },
    release() {
      holder.current = releaseSave(holder.current, who);
      setSaving(holder.current !== null);
    },
  });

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
          saveLock={lockFor("chore")}
        />
      ) : (
        <>
          <Segmented<AddSegment>
            label="What to add"
            fill
            options={SEGMENTS}
            value={segment}
            locked={saving}
            onChange={(next) => {
              if (canSwitchSegment(holder.current)) setSegment(next);
            }}
          />
          <div hidden={segment !== "expense"}>
            <ExpenseForm flockId={current.id} onSaved={close} saveLock={lockFor("expense")} />
          </div>
          <div hidden={segment !== "chore"}>
            <ChoreForm flockId={current.id} onSaved={close} saveLock={lockFor("chore")} />
          </div>
        </>
      )}
    </HsDialog>
  );
}
