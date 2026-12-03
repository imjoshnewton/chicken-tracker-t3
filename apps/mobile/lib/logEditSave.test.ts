import { describe, expect, it } from "bun:test";
import { TRPCClientError } from "@trpc/client";

import type { HistoryEgg } from "./history";
import { replaceHistoryItem } from "./historyCache";
import { logEditDraft, type LogUpdateInput } from "./logEdit";
import { createLogEditSaver } from "./logEditSave";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const tick = () => new Promise((res) => setTimeout(res, 0));

const saved: HistoryEgg = { id: "l1", date: "2026-12-01", count: 4, breedId: null, notes: null };

/** History's cached pages, the edit flow writing into them, and the refresh's `rest` held open by the test. */
function setup(update: (input: LogUpdateInput) => Promise<unknown>) {
  let cache = { pages: [{ items: [saved], nextCursor: null as number | null }], pageParams: [0] as unknown[] };
  const rest = deferred<void>();
  const calls: string[] = [];
  const locks: boolean[] = [];
  const saving: boolean[] = [];
  const releases: (string | undefined)[] = [];
  const refreshed: unknown[] = [];
  const saver = createLogEditSaver({
    update,
    beginSave: () => (o) => {
      releases.push(o);
    },
    refresh: async (flockId, days) => {
      refreshed.push([flockId, days]);
      return { rest: rest.promise };
    },
    cancelHistory: async () => {
      calls.push("cancel");
    },
    markPending: (_flockId, id) => calls.push(`mark ${id}`),
    applySaved: (flockId, item) => {
      expect(flockId).toBe("f1");
      calls.push("apply");
      cache = replaceHistoryItem(cache, item)!;
    },
    onSaved: () => calls.push("saved"),
    onDeleted: () => calls.push("deleted"),
    onFailed: () => calls.push("failed"),
    setSaving: (b) => saving.push(b),
    setLocked: (b) => locks.push(b),
  });
  /** History's Edit: the cached row, or null when the tap is ignored. */
  const reopen = () => (saver.locked() ? null : { ...cache.pages[0]!.items[0]!, flockId: "f1" });
  return { saver, rest, reopen, calls, locks, saving, releases, refreshed };
}

// Same day: the cache is patched in place (a moved day is left for the refetch; see historyEdits.test.ts).
const input: LogUpdateInput = { id: "l1", date: "2026-12-01", count: 6, breedId: null, notes: "" };

describe("createLogEditSaver with History's refresh still pending", () => {
  it("ignores a reopen until rest settles, then opens with the saved values", async () => {
    const s = setup(async () => ({ ...saved, count: 6, flockId: "f1" }));
    const saving = s.saver.save(s.reopen()!, input);
    await tick();
    // The sheet has closed (saving false, onSaved ran), but History's rows are still being re-read.
    expect(s.calls).toEqual(["cancel", "mark l1", "apply", "saved"]);
    expect(s.saving).toEqual([true, false]);
    expect(s.saver.inFlight()).toBe(false);
    expect(s.saver.locked()).toBe(true);
    expect(s.reopen()).toBeNull();
    expect(s.releases).toEqual([]);
    s.rest.resolve();
    expect(await saving).toBe("saved");
    expect(s.saver.locked()).toBe(false);
    expect(s.locks).toEqual([true, false]);
    expect(s.releases).toEqual(["ok"]);
    expect(s.refreshed).toEqual([["f1", ["2026-12-01"]]]);
    const again = s.reopen()!;
    expect(logEditDraft(again)).toEqual({ count: 6, date: "2026-12-01", breedId: null, notes: "" });
  });

  it("writes the submitted values when the update returns no row", async () => {
    const s = setup(async () => undefined);
    const saving = s.saver.save(s.reopen()!, input);
    s.rest.resolve();
    await saving;
    expect(s.reopen()!.count).toBe(6);
  });

  it("refuses a second save while locked", async () => {
    const s = setup(async () => ({ ...saved, count: 6 }));
    const first = s.saver.save(s.reopen()!, input);
    await tick();
    expect(await s.saver.save({ ...saved, flockId: "f1" }, input)).toBe("ignored");
    s.rest.resolve();
    await first;
  });

  it("keeps the edit on a failure and frees the lock at once", async () => {
    const s = setup(async () => {
      throw new Error("network");
    });
    expect(await s.saver.save(s.reopen()!, input)).toBe("failed");
    expect(s.calls).toEqual(["failed"]);
    expect(s.saver.locked()).toBe(false);
    expect(s.locks).toEqual([true, false]);
    expect(s.releases).toEqual(["failed"]);
    expect(s.reopen()!.count).toBe(4);
  });

  it("holds the lock through the refresh after a NOT_FOUND", async () => {
    const s = setup(async () => {
      const data = { code: "NOT_FOUND", httpStatus: 404 };
      throw TRPCClientError.from({ error: { message: "x", code: -32004, data } });
    });
    const saving = s.saver.save(s.reopen()!, input);
    await tick();
    expect(s.calls).toEqual(["deleted"]);
    expect(s.saver.locked()).toBe(true);
    s.rest.resolve();
    expect(await saving).toBe("deleted");
    expect(s.saver.locked()).toBe(false);
    expect(s.releases).toEqual(["failed"]);
    expect(s.refreshed).toEqual([["f1", "2026-12-01"]]);
  });
});
