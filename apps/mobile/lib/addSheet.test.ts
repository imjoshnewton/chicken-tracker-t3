import { describe, expect, it } from "bun:test";

import { addSheetTitle, addView, choreSeed } from "./addSheet";

describe("addView", () => {
  it("opens on the last segment when nothing is asked for", () => {
    expect(addView(undefined, "chore")).toEqual({ kind: "segments", segment: "chore" });
    expect(addView({}, "expense")).toEqual({ kind: "segments", segment: "expense" });
  });

  it("opens on the asked-for segment", () => {
    expect(addView({ segment: "expense" }, "chore")).toEqual({ kind: "segments", segment: "expense" });
    expect(addView({ segment: "chore" }, "expense")).toEqual({ kind: "segments", segment: "chore" });
  });

  it("opens the chore form alone for a given flock", () => {
    expect(addView({ flock: { id: "f2", name: "B" } }, "expense")).toEqual({
      kind: "chore",
      flockId: "f2",
      flockName: "B",
    });
    expect(addView({ flock: { id: "f2", name: "B" }, segment: "expense" }, "expense").kind).toBe("chore");
  });
});

describe("addSheetTitle", () => {
  it("names the flock being added to, and says Edit expense while editing", () => {
    expect(addSheetTitle({ kind: "segments", segment: "expense" }, "Hens")).toBe("Add to Hens");
    expect(addSheetTitle({ kind: "segments", segment: "chore" }, null)).toBe("Add to your flock");
    expect(addSheetTitle({ kind: "chore", flockId: "f2", flockName: "B" }, "Hens")).toBe("Add to B");
    expect(addSheetTitle({ kind: "editExpense" }, "Hens")).toBe("Edit expense");
  });
});

describe("choreSeed", () => {
  it("starts a flock's chore with the asked-for repeat", () => {
    expect(choreSeed({ flock: { id: "f2", name: "B" }, recurrence: "weekly" })).toEqual({
      flockId: "f2",
      patch: { recurrence: "weekly" },
    });
  });

  it("seeds nothing without a flock or a repeat", () => {
    expect(choreSeed(undefined)).toBeNull();
    expect(choreSeed({ flock: { id: "f2", name: "B" } })).toBeNull();
    expect(choreSeed({ segment: "chore", recurrence: "weekly" })).toBeNull();
  });
});
