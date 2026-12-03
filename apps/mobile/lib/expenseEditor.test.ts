import { describe, expect, it } from "bun:test";

import { expenseEditDraft, type ExpenseUpdateInput } from "./expenseEdit";
import { createExpenseEditor } from "./expenseEditor";
import type { HistoryExpense } from "./history";
import { replaceHistoryItem } from "./historyCache";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const tick = () => new Promise((res) => setTimeout(res, 0));

const saved: HistoryExpense = { id: "e1", date: "2026-12-01", amount: 12.5, category: "feed", memo: null };

/** History's cached pages, the edit flow writing into them, and the History refresh held open by the test. */
function setup(update: (input: ExpenseUpdateInput) => Promise<unknown>) {
  let cache = { pages: [{ items: [saved], nextCursor: null as number | null }], pageParams: [0] as unknown[] };
  const refresh = deferred<void>();
  const locks: boolean[] = [];
  const releases: (string | undefined)[] = [];
  const order: string[] = [];
  const editor = createExpenseEditor({
    update,
    beginSave: () => (o) => {
      releases.push(o);
    },
    refresh: () => refresh.promise,
    cancelHistory: async () => {
      order.push("cancel");
    },
    markPending: (_flockId, id) => order.push(`mark ${id}`),
    applySaved: (flockId, item) => {
      order.push("apply");
      expect(flockId).toBe("f1");
      cache = replaceHistoryItem(cache, item)!;
    },
    onSaved: () => {},
    onError: () => {},
    setSaving: () => {},
    setLocked: (b) => locks.push(b),
  });
  /** History's Edit: the cached row, or null when the tap is ignored. */
  const reopen = () => (editor.locked() ? null : { ...cache.pages[0]!.items[0]!, flockId: "f1" });
  return { editor, refresh, reopen, locks, releases, order };
}

describe("createExpenseEditor with History's refresh still pending", () => {
  const input: ExpenseUpdateInput = { id: "e1", date: "2026-12-01", amount: 20, category: "feed", memo: "" };

  it("ignores a reopen until the refresh settles, then opens with the saved values", async () => {
    const s = setup(async () => ({ ...saved, amount: 20, flockId: "f1" }));
    const target = s.reopen()!;
    const saving = s.editor.save(target, input);
    await tick();
    // The presenter has closed and the save is sent, but History hasn't re-read its rows.
    expect(s.editor.inFlight()).toBe(false);
    expect(s.editor.locked()).toBe(true);
    expect(s.reopen()).toBeNull();
    expect(s.order).toEqual(["cancel", "mark e1", "apply"]);
    s.refresh.resolve();
    expect(await saving).toBe("saved");
    expect(s.editor.locked()).toBe(false);
    expect(s.locks).toEqual([true, false]);
    expect(s.releases).toEqual(["ok"]);
    const again = s.reopen()!;
    expect(expenseEditDraft(again).amount).toBe("20");
  });

  it("writes the submitted values when the update returns no row", async () => {
    const s = setup(async () => undefined);
    const saving = s.editor.save(s.reopen()!, input);
    s.refresh.resolve();
    await saving;
    expect(s.reopen()!.amount).toBe(20);
  });

  it("releases the lock and leaves the cache alone when the update fails", async () => {
    const s = setup(async () => {
      throw new Error("network");
    });
    expect(await s.editor.save(s.reopen()!, input)).toBe("failed");
    expect(s.editor.locked()).toBe(false);
    expect(s.locks).toEqual([true, false]);
    expect(s.reopen()!.amount).toBe(12.5);
    expect(s.order).toEqual([]);
  });

  it("refuses a second save while locked", async () => {
    const s = setup(async () => ({ ...saved, amount: 20 }));
    const first = s.editor.save(s.reopen()!, input);
    await tick();
    expect(await s.editor.save({ ...saved, flockId: "f1" }, input)).toBe("ignored");
    s.refresh.resolve();
    await first;
  });
});
