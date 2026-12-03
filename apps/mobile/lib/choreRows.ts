import type { CompletionState } from "./choreCompletions";
import type { ChoreItem } from "./today";

export type ChoreRowView = {
  checked: boolean;
  /** Open chores can be ticked; an undoable one can be un-ticked. Saving and done chores can't be pressed. */
  checkboxEnabled: boolean;
  checkboxLabel: string;
  done: boolean;
  metaTone: "warm" | "accent" | "muted";
  /** The edit form opens only on a chore with no pending completion. */
  openable: boolean;
  hint: string | undefined;
};

export function choreRowView(item: ChoreItem, pending: CompletionState | null | undefined): ChoreRowView {
  const title = item.task.title;
  const checked = item.state === "done" || !!pending;
  return {
    checked,
    checkboxEnabled: pending === "undoable" || (!pending && item.state !== "done"),
    checkboxLabel: checked ? `${title}, done` : `Mark ${title} done`,
    done: checked,
    metaTone: item.state === "overdue" ? "warm" : item.state === "due" ? "accent" : "muted",
    openable: !pending,
    hint: pending === "saving" ? "Saving" : pending === "undoable" ? "Undo to edit" : undefined,
  };
}

/** A chore with a completion waiting out its undo window or saving: it can't be ticked again or edited. */
export function isChorePending(states: Readonly<Record<string, CompletionState>>, id: string): boolean {
  return !!states[id];
}

export type TaskRowView = { checked: boolean; tickable: boolean; editable: boolean; hint: string | undefined };

/** A task row on the flock detail screen: a pending completion shows as done and blocks ticking and editing. */
export function taskRowView(
  task: { completed: boolean | null },
  pending: CompletionState | null | undefined,
): TaskRowView {
  return {
    checked: !!task.completed || !!pending,
    tickable: !task.completed && !pending,
    editable: !pending,
    hint: pending === "saving" ? "Saving" : pending === "undoable" ? "Undo on Today to edit" : undefined,
  };
}

/** Undoable and saving chores count as done. */
export function choresLeft(
  items: ChoreItem[],
  states: Record<string, CompletionState>,
): { left: number; total: number } {
  const left = items.filter((i) => i.state !== "done" && !states[i.task.id]).length;
  return { left, total: items.length };
}

export function choreToggleAction(
  item: ChoreItem,
  pending: CompletionState | null | undefined,
): "tick" | "undo" | "none" {
  if (pending === "undoable") return "undo";
  if (pending || item.state === "done") return "none";
  return "tick";
}

/**
 * Completions whose commit resolved (`committed`: id → flock id) and can leave the "saving" state: the current
 * flock's refreshed task list shows them completed or no longer lists them, or they belong to another flock
 * (whose list isn't on screen).
 */
export function idsToSettle(
  committed: ReadonlyMap<string, string>,
  states: Readonly<Record<string, CompletionState>>,
  currentFlockId: string | null,
  tasks: readonly { id: string; completed: boolean | null }[] | undefined,
): string[] {
  const out: string[] = [];
  committed.forEach((flockId, id) => {
    if (states[id] !== "saving") return;
    if (flockId !== currentFlockId) {
      out.push(id);
      return;
    }
    if (!tasks) return;
    const task = tasks.find((t) => t.id === id);
    if (!task || task.completed) out.push(id);
  });
  return out;
}

/** The cached flock with one task marked completed at `completedAt`, so the list reflects a confirmed save at once. */
export function withTaskCompleted<T extends { id: string }, F extends { tasks: T[] }>(
  flock: F | undefined,
  id: string,
  completedAt: string,
): F | undefined {
  if (!flock) return flock;
  return {
    ...flock,
    tasks: flock.tasks.map((t) => (t.id === id ? { ...t, completed: true, completedAt } : t)),
  };
}
