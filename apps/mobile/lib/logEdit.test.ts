import { describe, expect, it } from "bun:test";

import { TRPCClientError } from "@trpc/client";

import {
  LOG_NOTES_MESSAGE,
  breedsStateOf,
  canSaveLogEdit,
  editableBreeds,
  logEditDraft,
  logEditFailure,
  logEditRefreshDays,
  logNotesError,
  logUpdateInput,
  type LogEditTarget,
} from "./logEdit";

const target: LogEditTarget = {
  id: "l1",
  flockId: "f1",
  date: "2026-12-01",
  count: 7,
  breedId: "b1",
  notes: null,
};

const breed = (id: string, deleted = false) => ({ id, name: null, breed: `Breed ${id}`, deleted });

describe("logEditDraft", () => {
  it("starts from the log: its breed, and empty notes for none", () => {
    expect(logEditDraft(target)).toEqual({ count: 7, date: "2026-12-01", breedId: "b1", notes: "" });
  });

  it("keeps the log's notes", () => {
    expect(logEditDraft({ ...target, notes: "Two cracked" }).notes).toBe("Two cracked");
  });
});

describe("editableBreeds", () => {
  it("keeps a deleted kept breed, drops other deleted ones, in order", () => {
    const all = [breed("b0"), breed("b1", true), breed("b2", true), breed("b3")];
    expect(editableBreeds(all, "b1").map((b) => b.id)).toEqual(["b0", "b1", "b3"]);
    expect(editableBreeds(all, null).map((b) => b.id)).toEqual(["b0", "b3"]);
  });

  it("is empty while there is no list", () => {
    expect(editableBreeds(undefined, "b1")).toEqual([]);
  });
});

describe("logUpdateInput", () => {
  it("a failed breed query leaves the log's breed as it was", () => {
    // No breed list at all: the chips are empty, and the draft's breed is the log's own.
    expect(editableBreeds(undefined, target.breedId)).toEqual([]);
    expect(logUpdateInput(target, logEditDraft(target))).toEqual({
      id: "l1",
      date: "2026-12-01",
      count: 7,
      breedId: "b1",
      notes: "",
    });
  });

  it("a soft-deleted breed is still a chip, and is kept", () => {
    const chips = editableBreeds([breed("b0"), breed("b1", true)], "b1");
    expect(chips.map((b) => b.id)).toContain("b1");
    expect(logUpdateInput(target, logEditDraft(target))?.breedId).toBe("b1");
  });

  it("an explicit clear sends null; another chip sends its id", () => {
    expect(logUpdateInput(target, { ...logEditDraft(target), breedId: null })?.breedId).toBeNull();
    expect(logUpdateInput(target, { ...logEditDraft(target), breedId: "b0" })?.breedId).toBe("b0");
  });

  it("sends the edited day, count and trimmed notes", () => {
    const draft = { count: 3, date: "2026-11-30" as const, breedId: "b1", notes: "  late  " };
    expect(logUpdateInput(target, draft)).toEqual({
      id: "l1",
      date: "2026-11-30",
      count: 3,
      breedId: "b1",
      notes: "late",
    });
  });
});

describe("notes limit", () => {
  it("500 characters is fine; 501 is refused and the text is kept", () => {
    const ok = { ...logEditDraft(target), notes: "a".repeat(500) };
    expect(logNotesError(ok)).toBeNull();
    expect(logUpdateInput(target, ok)?.notes).toBe("a".repeat(500));

    const long = "a".repeat(501);
    const over = { ...logEditDraft(target), notes: long };
    expect(logNotesError(over)).toBe("notes");
    expect(logUpdateInput(target, over)).toBeNull();
    expect(over.notes).toBe(long);
  });

  it("is measured trimmed", () => {
    expect(logNotesError({ ...logEditDraft(target), notes: ` ${"a".repeat(500)} ` })).toBeNull();
  });

  it("says what to fix", () => {
    expect(LOG_NOTES_MESSAGE).toBe("Keep the notes under 500 characters.");
  });
});

describe("canSaveLogEdit", () => {
  it("waits for the breeds and for a save in flight", () => {
    expect(canSaveLogEdit("loading", false)).toBe(false);
    expect(canSaveLogEdit("failed", false)).toBe(true);
    expect(canSaveLogEdit("ready", false)).toBe(true);
    expect(canSaveLogEdit("ready", true)).toBe(false);
  });
});

describe("breedsStateOf", () => {
  it("loading until data or an error; data wins over a later error", () => {
    expect(breedsStateOf({ data: undefined, isError: false })).toBe("loading");
    expect(breedsStateOf({ data: undefined, isError: true })).toBe("failed");
    expect(breedsStateOf({ data: [], isError: false })).toBe("ready");
    expect(breedsStateOf({ data: [], isError: true })).toBe("ready");
  });
});

describe("logEditRefreshDays", () => {
  it("refreshes the one day, or both when the date moved", () => {
    expect(logEditRefreshDays("2026-12-01", "2026-12-01")).toEqual(["2026-12-01"]);
    expect(logEditRefreshDays("2026-12-01", "2026-11-30")).toEqual(["2026-12-01", "2026-11-30"]);
  });
});

describe("logEditFailure", () => {
  const serverError = (code: string) =>
    TRPCClientError.from({ error: { message: "x", code: -32004, data: { code, httpStatus: 404 } } });

  it("NOT_FOUND means the log was deleted", () => {
    expect(logEditFailure(serverError("NOT_FOUND"))).toBe("deleted");
  });

  it("anything else failed", () => {
    expect(logEditFailure(serverError("INTERNAL_SERVER_ERROR"))).toBe("failed");
    expect(logEditFailure(new Error("Network request failed"))).toBe("failed");
    expect(logEditFailure(undefined)).toBe("failed");
  });
});
