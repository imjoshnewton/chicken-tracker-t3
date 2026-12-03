import { describe, expect, it } from "bun:test";
import { todayDateOnly, utcTimestamp } from "@flocknerd/shared";

import {
  choreRowView,
  choresLeft,
  choreToggleAction,
  idsToSettle,
  isChorePending,
  taskRowView,
  withTaskCompleted,
} from "./choreRows";
import { choresForToday, type ChoreItem, type ChoreTask } from "./today";

function task(id: string, over: Partial<ChoreTask> = {}): ChoreTask {
  return { id, title: `Task ${id}`, dueDate: "2026-12-02 00:00:00", recurrence: null, completed: false, completedAt: null, ...over };
}
function item(id: string, state: ChoreItem["state"], meta = "Today"): ChoreItem {
  return { task: task(id, state === "done" ? { completed: true } : {}), state, meta };
}

describe("choreRowView", () => {
  it("open overdue chore: unchecked, tickable, openable, warm meta", () => {
    expect(choreRowView(item("a", "overdue", "Overdue"), null)).toEqual({
      checked: false,
      checkboxEnabled: true,
      checkboxLabel: "Mark Task a done",
      done: false,
      metaTone: "warm",
      openable: true,
      hint: undefined,
    });
  });
  it("open due chore uses accent meta", () => {
    expect(choreRowView(item("a", "due"), null).metaTone).toBe("accent");
  });
  it("done chore: checked, checkbox disabled, still openable, muted", () => {
    expect(choreRowView(item("a", "done", "Done"), null)).toEqual({
      checked: true,
      checkboxEnabled: false,
      checkboxLabel: "Task a, done",
      done: true,
      metaTone: "muted",
      openable: true,
      hint: undefined,
    });
  });
  it("undoable chore: checked, checkbox enabled (un-ticks), not openable, hint Undo to edit", () => {
    expect(choreRowView(item("a", "due"), "undoable")).toEqual({
      checked: true,
      checkboxEnabled: true,
      checkboxLabel: "Task a, done",
      done: true,
      metaTone: "accent",
      openable: false,
      hint: "Undo to edit",
    });
  });
  it("saving chore: checked, checkbox disabled, not openable, hint Saving", () => {
    const v = choreRowView(item("a", "overdue", "Overdue"), "saving");
    expect(v).toMatchObject({ checked: true, checkboxEnabled: false, done: true, openable: false, hint: "Saving" });
  });
});

describe("choresLeft", () => {
  it("counts open chores without a pending completion", () => {
    const items = [item("a", "overdue"), item("b", "due"), item("c", "due"), item("d", "done")];
    expect(choresLeft(items, {})).toEqual({ left: 3, total: 4 });
    expect(choresLeft(items, { b: "undoable", c: "saving" })).toEqual({ left: 1, total: 4 });
  });
  it("ignores pending states for chores not in the list", () => {
    expect(choresLeft([item("a", "due")], { zz: "saving" })).toEqual({ left: 1, total: 1 });
  });
  it("empty list", () => {
    expect(choresLeft([], {})).toEqual({ left: 0, total: 0 });
  });
});

describe("choreToggleAction", () => {
  it("ticks open chores, un-ticks undoable ones, ignores saving and done", () => {
    expect(choreToggleAction(item("a", "due"), null)).toBe("tick");
    expect(choreToggleAction(item("a", "overdue"), null)).toBe("tick");
    expect(choreToggleAction(item("a", "due"), "undoable")).toBe("undo");
    expect(choreToggleAction(item("a", "due"), "saving")).toBe("none");
    expect(choreToggleAction(item("a", "done"), null)).toBe("none");
  });
});

describe("idsToSettle", () => {
  const committed = new Map([
    ["shown-done", "f1"],
    ["shown-open", "f1"],
    ["gone", "f1"],
    ["other-flock", "f2"],
    ["not-saving", "f1"],
  ]);
  const states = {
    "shown-done": "saving",
    "shown-open": "saving",
    gone: "saving",
    "other-flock": "saving",
  } as const;
  const tasks = [task("shown-done", { completed: true }), task("shown-open")];

  it("settles saving chores the refreshed list shows completed or no longer has, and other flocks' chores", () => {
    expect(idsToSettle(committed, states, "f1", tasks).sort()).toEqual(["gone", "other-flock", "shown-done"]);
  });
  it("waits while the flock's tasks have not loaded", () => {
    expect(idsToSettle(committed, states, "f1", undefined)).toEqual(["other-flock"]);
  });
  it("never settles a chore that is not saving", () => {
    expect(idsToSettle(new Map([["a", "f1"]]), { a: "undoable" }, "f1", [])).toEqual([]);
    expect(idsToSettle(new Map([["a", "f1"]]), {}, "f1", [])).toEqual([]);
  });
});

describe("withTaskCompleted", () => {
  const flock = { name: "f", tasks: [task("a"), task("b")] };
  it("marks only the matching task completed with the given completedAt", () => {
    const next = withTaskCompleted(flock, "b", "2026-12-02 10:00:00.000");
    expect(next?.tasks[1]).toEqual({ ...task("b"), completed: true, completedAt: "2026-12-02 10:00:00.000" });
    expect(next?.tasks[0]).toBe(flock.tasks[0]);
    expect(next?.name).toBe("f");
    expect(flock.tasks[1]!.completed).toBe(false);
  });
  it("leaves missing data alone", () => {
    expect(withTaskCompleted(undefined, "a", "x")).toBeUndefined();
  });
  it("a completed task from today shows as done and settles", () => {
    const stamp = utcTimestamp(new Date());
    const next = withTaskCompleted({ tasks: [task("a", { dueDate: stamp })] }, "a", stamp)!;
    const items = choresForToday(next.tasks, todayDateOnly());
    expect(items.map((i) => i.state)).toEqual(["done"]);
    expect(idsToSettle(new Map([["a", "f1"]]), { a: "saving" }, "f1", next.tasks)).toEqual(["a"]);
  });
});

describe("isChorePending", () => {
  it("undoable and saving ids are pending; others are not", () => {
    const states = { a: "undoable", b: "saving" } as const;
    expect(isChorePending(states, "a")).toBe(true);
    expect(isChorePending(states, "b")).toBe(true);
    expect(isChorePending(states, "c")).toBe(false);
    expect(isChorePending({}, "a")).toBe(false);
  });
});

describe("taskRowView (flock detail)", () => {
  it("an open task with nothing pending can be ticked and edited", () => {
    expect(taskRowView({ completed: false }, null)).toEqual({ checked: false, tickable: true, editable: true, hint: undefined });
  });
  it("a completed task is checked, can't be ticked, can still be edited", () => {
    expect(taskRowView({ completed: true }, null)).toEqual({ checked: true, tickable: false, editable: true, hint: undefined });
  });
  it("an undoable completion shows as done and blocks ticking and editing", () => {
    expect(taskRowView({ completed: false }, "undoable")).toEqual({
      checked: true,
      tickable: false,
      editable: false,
      hint: "Undo on Today to edit",
    });
  });
  it("a saving completion shows as done and blocks ticking and editing", () => {
    expect(taskRowView({ completed: false }, "saving")).toEqual({ checked: true, tickable: false, editable: false, hint: "Saving" });
  });
  it("a null completed flag counts as open", () => {
    expect(taskRowView({ completed: null }, undefined).tickable).toBe(true);
  });
});
