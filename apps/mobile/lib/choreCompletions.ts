export type CompletionState = "undoable" | "saving";
export type ChoreCompletion = { id: string; flockId: string; recurrence: string };

type Entry = { completion: ChoreCompletion; state: CompletionState; handle: unknown };

export function createChoreCompletions(opts: {
  schedule: (fn: () => void, ms: number) => unknown;
  cancel: (handle: unknown) => void;
  delayMs: number;
  commit: (c: ChoreCompletion) => Promise<void>;
  onChange: (states: Record<string, CompletionState>) => void;
}) {
  const entries = new Map<string, Entry>();

  const emit = () => {
    const out: Record<string, CompletionState> = {};
    entries.forEach((e, id) => {
      out[id] = e.state;
    });
    opts.onChange(out);
  };

  const start = (id: string) => {
    const entry = entries.get(id);
    if (!entry || entry.state !== "undoable") return;
    opts.cancel(entry.handle);
    entry.state = "saving";
    entry.handle = null;
    emit();
    opts.commit(entry.completion).catch(() => {
      if (entries.get(id) === entry) {
        entries.delete(id);
        emit();
      }
    });
  };

  const undo = (id: string) => {
    const entry = entries.get(id);
    if (!entry || entry.state !== "undoable") return;
    opts.cancel(entry.handle);
    entries.delete(id);
    emit();
  };

  return {
    tick(c: ChoreCompletion) {
      const existing = entries.get(c.id);
      if (existing) {
        if (existing.state === "undoable") undo(c.id);
        return;
      }
      const completion = { ...c };
      const entry: Entry = { completion, state: "undoable", handle: null };
      entries.set(c.id, entry);
      entry.handle = opts.schedule(() => start(c.id), opts.delayMs);
      emit();
    },
    /** Saves at once, with no undo window (screens with no undo toast). Does nothing for a pending id. */
    commitNow(c: ChoreCompletion) {
      if (entries.has(c.id)) return;
      entries.set(c.id, { completion: { ...c }, state: "undoable", handle: null });
      start(c.id);
    },
    undo,
    flush() {
      for (const id of [...entries.keys()]) start(id);
    },
    state(id: string): CompletionState | null {
      return entries.get(id)?.state ?? null;
    },
    settle(id: string) {
      if (entries.delete(id)) emit();
    },
  };
}
