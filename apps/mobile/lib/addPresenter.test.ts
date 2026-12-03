import { describe, expect, it } from "bun:test";

import { newChoreForm } from "@flocknerd/shared";

import { addDraftsReducer, choreDraftOf, emptyAddDrafts, type AddDrafts } from "./addDrafts";
import { addPresenterReducer, type AddPresenterState } from "./addPresenter";
import { createSaveController } from "./saveController";

const closed: AddPresenterState = { open: null };

describe("addPresenterReducer", () => {
  it("keeps the form sheet chosen at a wide open through a narrowing resize", () => {
    let s = addPresenterReducer(closed, { type: "open", width: 1194 });
    expect(s.open).toBe("formSheet");
    s = addPresenterReducer(s, { type: "resize", width: 600 });
    expect(s.open).toBe("formSheet");
    const again = addPresenterReducer(s, { type: "open", width: 600 });
    expect(again).toBe(s);
    s = addPresenterReducer(s, { type: "dismissed" });
    expect(s.open).toBeNull();
  });

  it("keeps the bottom sheet chosen at a narrow open through a widening resize", () => {
    let s = addPresenterReducer(closed, { type: "open", width: 600 });
    expect(s.open).toBe("sheet");
    s = addPresenterReducer(s, { type: "resize", width: 1194 });
    expect(s.open).toBe("sheet");
    s = addPresenterReducer(s, { type: "dismissed" });
    expect(s.open).toBeNull();
    expect(addPresenterReducer(s, { type: "open", width: 1194 }).open).toBe("formSheet");
  });

  it("switches at 780 pt", () => {
    expect(addPresenterReducer(closed, { type: "open", width: 779 }).open).toBe("sheet");
    expect(addPresenterReducer(closed, { type: "open", width: 780 }).open).toBe("formSheet");
  });

  it("never changes state on resize, open or closed", () => {
    expect(addPresenterReducer(closed, { type: "resize", width: 1194 })).toBe(closed);
  });
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("a chore save keeps the presenter chosen at open across a resize", () => {
  const now = () => new Date(2026, 11, 3, 12, 0, 0);
  const cases = [
    { name: "wide to narrow", openAt: 1194, resizeTo: 600, chosen: "formSheet", next: "sheet" },
    { name: "narrow to wide", openAt: 600, resizeTo: 1194, chosen: "sheet", next: "formSheet" },
  ] as const;

  for (const c of cases) {
    for (const outcome of ["resolves", "rejects"] as const) {
      it(`${c.name}, send ${outcome}`, async () => {
        let state: AddPresenterState = { open: null };
        let drafts: AddDrafts = addDraftsReducer(
          emptyAddDrafts,
          { type: "patchChore", flockId: "f1", patch: { title: "Clean coop", recurrence: "weekly" } },
          now,
        );
        const d = deferred<unknown>();
        const sent: unknown[] = [];
        const releases: (string | undefined)[] = [];
        let closes = 0;
        let errors = 0;
        const controller = createSaveController<{ title: string; flockId: string }>({
          send: (input) => {
            sent.push(input);
            return d.promise;
          },
          beginSave: () => (o) => {
            releases.push(o);
          },
          refresh: () => Promise.resolve(),
          onSaved: () => {
            drafts = addDraftsReducer(drafts, { type: "savedChore", flockId: "f1" }, now);
            closes += 1;
            state = addPresenterReducer(state, { type: "dismissed" });
          },
          onError: () => {
            errors += 1;
          },
          setSaving: () => {},
        });

        state = addPresenterReducer(state, { type: "open", width: c.openAt });
        expect(state.open).toBe(c.chosen);

        const before = choreDraftOf(drafts, "f1", now);
        const pending = controller.save({ title: before.title, flockId: "f1" });
        state = addPresenterReducer(state, { type: "resize", width: c.resizeTo });
        expect(state.open).toBe(c.chosen);
        expect(controller.inFlight()).toBe(true);

        if (outcome === "resolves") d.resolve({});
        else d.reject(new Error("network"));
        const result = await pending;

        expect(sent).toHaveLength(1);
        if (outcome === "resolves") {
          expect(result).toBe("saved");
          expect(closes).toBe(1);
          expect(errors).toBe(0);
          expect(releases).toEqual(["ok"]);
          expect(state.open).toBeNull();
          expect(choreDraftOf(drafts, "f1", now)).toEqual(newChoreForm(now()));
          state = addPresenterReducer(state, { type: "open", width: c.resizeTo });
          expect(state.open).toBe(c.next);
        } else {
          expect(result).toBe("failed");
          expect(closes).toBe(0);
          expect(errors).toBe(1);
          expect(releases).toEqual(["failed"]);
          expect(state.open).toBe(c.chosen);
          expect(choreDraftOf(drafts, "f1", now)).toEqual(before);
        }
      });
    }
  }
});
