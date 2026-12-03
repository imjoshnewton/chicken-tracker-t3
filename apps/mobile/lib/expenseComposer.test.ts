import { describe, expect, it } from "bun:test";

import type { ExpenseDraft } from "./addDraft";
import { addPresenterReducer, type AddPresenterState } from "./addPresenter";
import { createExpenseComposer } from "./expenseComposer";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const today = "2026-12-03";

function draft(p: Partial<ExpenseDraft> = {}): ExpenseDraft {
  return { flockId: "f1", amount: "12.50", category: "feed", memo: " feed ", date: null, ...p };
}

function stubs(send: (input: unknown) => Promise<unknown> = () => Promise.resolve({})) {
  const calls: string[] = [];
  const sent: unknown[] = [];
  const releases: (string | undefined)[] = [];
  const saving: boolean[] = [];
  const deps = {
    send: (input: Parameters<Parameters<typeof createExpenseComposer>[0]["send"]>[0]) => {
      sent.push(input);
      calls.push("send");
      return send(input);
    },
    beginSave: () => {
      calls.push("begin");
      return (outcome?: "ok" | "failed") => {
        releases.push(outcome);
      };
    },
    refresh: () => {
      calls.push("refresh");
      return Promise.resolve();
    },
    onSaved: () => {
      calls.push("saved");
    },
    onError: () => {
      calls.push("error");
    },
    setSaving: (b: boolean) => {
      saving.push(b);
    },
  };
  return { deps, calls, sent, releases, saving };
}

describe("presenter retained across a resize during a save", () => {
  const cases = [
    { name: "wide to narrow", openAt: 1194, resizeTo: 600, chosen: "formSheet", next: "sheet" },
    { name: "narrow to wide", openAt: 600, resizeTo: 1194, chosen: "sheet", next: "formSheet" },
  ] as const;

  for (const c of cases) {
    for (const outcome of ["resolves", "rejects"] as const) {
      it(`${c.name}, send ${outcome}`, async () => {
        let state: AddPresenterState = { open: null };
        const d = deferred<unknown>();
        const s = stubs(() => d.promise);
        let savedRuns = 0;
        let errorRuns = 0;
        const composer = createExpenseComposer({
          ...s.deps,
          onSaved: () => {
            savedRuns += 1;
            // The close the presenter passed in, then the toast.
            state = addPresenterReducer(state, { type: "dismissed" });
          },
          onError: () => {
            errorRuns += 1;
          },
        });

        state = addPresenterReducer(state, { type: "open", width: c.openAt });
        expect(state.open).toBe(c.chosen);

        const input = Object.freeze(draft());
        const snapshot = { ...input };
        const pending = composer.save(input, "f1", today);
        state = addPresenterReducer(state, { type: "resize", width: c.resizeTo });
        expect(state.open).toBe(c.chosen);
        expect(composer.inFlight()).toBe(true);

        if (outcome === "resolves") d.resolve({});
        else d.reject(new Error("network"));
        const result = await pending;

        expect(s.sent).toHaveLength(1);
        if (outcome === "resolves") {
          expect(result).toBe("saved");
          expect(savedRuns).toBe(1);
          expect(errorRuns).toBe(0);
          expect(state.open).toBeNull();
          state = addPresenterReducer(state, { type: "open", width: c.resizeTo });
          expect(state.open).toBe(c.next);
        } else {
          expect(result).toBe("failed");
          expect(errorRuns).toBe(1);
          expect(savedRuns).toBe(0);
          expect(input).toEqual(snapshot);
          expect(state.open).toBe(c.chosen);
        }
      });
    }
  }
});

describe("createExpenseComposer", () => {
  it("sends a valid draft once and resolves saved", async () => {
    const s = stubs();
    const composer = createExpenseComposer(s.deps);
    const result = await composer.save(draft({ date: "2026-12-01" }), "f1", today);
    expect(result).toBe("saved");
    expect(s.sent).toEqual([{ flockId: "f1", date: "2026-12-01", amount: 12.5, category: "feed", memo: "feed" }]);
    expect(s.calls.indexOf("saved")).toBeLessThan(s.calls.indexOf("refresh"));
    expect(s.releases).toEqual(["ok"]);
    expect(composer.inFlight()).toBe(false);
  });

  it("uses today for an untouched date", async () => {
    const s = stubs();
    await createExpenseComposer(s.deps).save(draft(), "f1", today);
    expect((s.sent[0] as { date: string }).date).toBe(today);
  });

  it("ignores a second save while the first is pending", async () => {
    const d = deferred<unknown>();
    const s = stubs(() => d.promise);
    const composer = createExpenseComposer(s.deps);
    const first = composer.save(draft(), "f1", today);
    expect(await composer.save(draft(), "f1", today)).toBe("ignored");
    expect(s.sent).toHaveLength(1);
    d.resolve({});
    expect(await first).toBe("saved");
    expect(s.sent).toHaveLength(1);
  });

  it("ignores an unparsable amount without taking the lock", async () => {
    const s = stubs();
    const composer = createExpenseComposer(s.deps);
    expect(await composer.save(draft({ amount: "" }), "f1", today)).toBe("ignored");
    expect(s.sent).toHaveLength(0);
    expect(s.calls).not.toContain("begin");
    expect(s.saving).toEqual([]);
  });

  it("refuses an amount over $1,000,000 before sending, without taking the lock", async () => {
    const s = stubs();
    const composer = createExpenseComposer(s.deps);
    const input = Object.freeze(draft({ amount: "2000000" }));
    expect(await composer.save(input, "f1", today)).toBe("invalid");
    expect(input.amount).toBe("2000000");
    expect(s.sent).toHaveLength(0);
    expect(s.calls).not.toContain("begin");
    expect(s.saving).toEqual([]);
    expect(composer.inFlight()).toBe(false);
  });

  it("refuses a note over 500 characters before sending", async () => {
    const s = stubs();
    const composer = createExpenseComposer(s.deps);
    expect(await composer.save(draft({ memo: "a".repeat(501) }), "f1", today)).toBe("invalid");
    expect(s.sent).toHaveLength(0);
    expect(s.calls).not.toContain("begin");
    expect(await composer.save(draft({ amount: "1000000", memo: "a".repeat(500) }), "f1", today)).toBe("saved");
  });

  it("leaves out an empty memo", async () => {
    const s = stubs();
    await createExpenseComposer(s.deps).save(draft({ memo: "   " }), "f1", today);
    expect(Object.keys(s.sent[0] as object)).not.toContain("memo");
  });

  it("reports a failed send", async () => {
    const s = stubs(() => Promise.reject(new Error("x")));
    const composer = createExpenseComposer(s.deps);
    expect(await composer.save(draft(), "f1", today)).toBe("failed");
    expect(s.calls.filter((c) => c === "error")).toHaveLength(1);
    expect(s.calls).not.toContain("saved");
    expect(s.calls).not.toContain("refresh");
    expect(s.releases).toEqual(["failed"]);
    expect(s.saving).toEqual([true, false]);
    expect(composer.inFlight()).toBe(false);
  });

  it("sets saving true then false on success", async () => {
    const s = stubs();
    await createExpenseComposer(s.deps).save(draft(), "f1", today);
    expect(s.saving).toEqual([true, false]);
  });

  it("still resolves saved when the refresh rejects", async () => {
    const s = stubs();
    const composer = createExpenseComposer({ ...s.deps, refresh: () => Promise.reject(new Error("r")) });
    expect(await composer.save(draft(), "f1", today)).toBe("saved");
    expect(s.releases).toEqual(["ok"]);
  });

  it("holds the lock through the refresh but frees the composer once saved", async () => {
    const r = deferred<void>();
    const s = stubs();
    const composer = createExpenseComposer({ ...s.deps, refresh: () => r.promise });
    const pending = composer.save(draft(), "f1", today);
    await new Promise((res) => setTimeout(res, 0));
    expect(composer.inFlight()).toBe(false);
    expect(s.saving).toEqual([true, false]);
    expect(s.releases).toEqual([]);
    r.resolve();
    await pending;
    expect(s.releases).toEqual(["ok"]);
  });
});
