"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { EditableTask } from "../../../lib/screens/add-forms";
import { AddDialog, type AddMode, type AddSegment } from "./AddDialog";

type AddDialogContextValue = {
  /** Opens "Add to {flock}" on `segment` (Expense by default). Focus returns to `opener` on close. */
  openAdd(segment?: AddSegment, opener?: HTMLElement | null): void;
  /** Opens "Edit chore" for `task`. Focus returns to `opener` on close (the page title after a delete). */
  editChore(task: EditableTask, opener?: HTMLElement | null): void;
};

const AddDialogContext = createContext<AddDialogContextValue | null>(null);

function activeElement(): HTMLElement | null {
  return typeof document !== "undefined" && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
}

/** Owns the one Add / Edit chore dialog of the app shell. Mount inside `CurrentFlockProvider`. */
export function AddDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AddMode>({ kind: "add", segment: "expense" });
  // Bumped on every open so each opening starts with fresh forms.
  const [session, setSession] = useState(0);
  const opener = useRef<HTMLElement | null>(null);

  const show = useCallback((next: AddMode, from: HTMLElement | null | undefined) => {
    opener.current = from === undefined ? activeElement() : from;
    setMode(next);
    setSession((n) => n + 1);
    setOpen(true);
  }, []);

  const value = useMemo<AddDialogContextValue>(
    () => ({
      openAdd: (segment = "expense", from) => show({ kind: "add", segment }, from),
      editChore: (task, from) => show({ kind: "edit", task }, from),
    }),
    [show],
  );

  return (
    <AddDialogContext.Provider value={value}>
      {children}
      <AddDialog
        key={session}
        open={open}
        mode={mode}
        onOpenChange={setOpen}
        returnFocusTo={() => opener.current}
        onDeleted={() => {
          // The edited row is gone: focus falls back to the page heading.
          opener.current = null;
          setOpen(false);
        }}
      />
    </AddDialogContext.Provider>
  );
}

export function useAddDialog(): AddDialogContextValue {
  const ctx = useContext(AddDialogContext);
  if (!ctx) throw new Error("useAddDialog must be used inside AddDialogProvider");
  return ctx;
}
