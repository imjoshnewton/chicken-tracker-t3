import { describe, expect, it } from "bun:test";
import { createChoreCompletions, type ChoreCompletion, type CompletionState } from "./chore-completions";

function setup() {
  const timers = new Map<number, () => void>();
  let next = 1;
  const commits: { c: ChoreCompletion; resolve: () => void; reject: (e: unknown) => void }[] = [];
  const changes: Record<string, CompletionState>[] = [];
  const cc = createChoreCompletions({
    schedule: (fn) => {
      timers.set(next, fn);
      return next++;
    },
    cancel: (h) => {
      timers.delete(h as number);
    },
    delayMs: 4000,
    commit: (c) =>
      new Promise<void>((resolve, reject) => {
        commits.push({ c, resolve, reject });
      }),
    onChange: (s) => changes.push(s),
  });
  const fireAll = () => {
    const fns = [...timers.values()];
    for (const fn of fns) fn();
  };
  return { cc, timers, commits, changes, fireAll };
}

const c1: ChoreCompletion = { id: "t1", flockId: "f1", recurrence: "daily" };
const c2: ChoreCompletion = { id: "t2", flockId: "f2", recurrence: "" };
const tick = () => new Promise(r => setTimeout(r, 0));

describe("createChoreCompletions", () => {
  it("tick then fire commits once and is saving", () => {
    const { cc, commits, fireAll } = setup();
    cc.tick(c1);
    expect(cc.state("t1")).toBe("undoable");
    fireAll();
    expect(cc.state("t1")).toBe("saving");
    expect(commits.length).toBe(1);
    expect(commits[0]!.c).toEqual(c1);
  });
  it("second tick un-ticks", () => {
    const { cc, commits, fireAll } = setup();
    cc.tick(c1);
    cc.tick(c1);
    expect(cc.state("t1")).toBeNull();
    fireAll();
    expect(commits.length).toBe(0);
  });
  it("undo cancels", () => {
    const { cc, commits, fireAll, timers } = setup();
    cc.tick(c1);
    cc.undo("t1");
    expect(cc.state("t1")).toBeNull();
    expect(timers.size).toBe(0);
    fireAll();
    expect(commits.length).toBe(0);
  });
  it("flush commits once; later fire is a no-op", () => {
    const { cc, commits } = setup();
    cc.tick(c1);
    cc.flush();
    expect(commits.length).toBe(1);
    expect(cc.state("t1")).toBe("saving");
    cc.flush();
    expect(commits.length).toBe(1);
  });
  it("tick and undo while saving do nothing", () => {
    const { cc, commits, fireAll } = setup();
    cc.tick(c1);
    fireAll();
    cc.tick(c1);
    cc.undo("t1");
    expect(cc.state("t1")).toBe("saving");
    expect(commits.length).toBe(1);
  });
  it("rejected commit removes the key", async () => {
    const { cc, commits, fireAll } = setup();
    cc.tick(c1);
    fireAll();
    commits[0]!.reject(new Error("no"));
    await tick();
    expect(cc.state("t1")).toBeNull();
  });
  it("resolved commit stays saving until settle", async () => {
    const { cc, commits, fireAll, changes } = setup();
    cc.tick(c1);
    fireAll();
    commits[0]!.resolve();
    await tick();
    expect(cc.state("t1")).toBe("saving");
    cc.settle("t1");
    expect(cc.state("t1")).toBeNull();
    expect(changes[changes.length - 1]).toEqual({});
  });
  it("keys are independent and onChange gets the full map", () => {
    const { cc, commits, changes } = setup();
    cc.tick(c1);
    cc.tick(c2);
    expect(changes[changes.length - 1]).toEqual({ t1: "undoable", t2: "undoable" });
    cc.undo("t1");
    expect(cc.state("t2")).toBe("undoable");
    cc.flush();
    expect(commits.map(x => x.c)).toEqual([c2]);
    expect(changes[changes.length - 1]).toEqual({ t2: "saving" });
  });
  it("commit receives values captured at tick time", () => {
    const { cc, commits, fireAll } = setup();
    const captured = { id: "t9", flockId: "flock-A", recurrence: "weekly" };
    cc.tick(captured);
    captured.flockId = "flock-B";
    fireAll();
    expect(commits[0]!.c).toEqual({ id: "t9", flockId: "flock-A", recurrence: "weekly" });
  });
  it("commitNow saves at once with no undo window and is saving", () => {
    const { cc, commits, timers } = setup();
    cc.commitNow(c1);
    expect(cc.state("t1")).toBe("saving");
    expect(commits.length).toBe(1);
    expect(timers.size).toBe(0);
  });
  it("commitNow on a pending id does nothing (no second request, undo window untouched)", () => {
    const { cc, commits } = setup();
    cc.tick(c1);
    cc.commitNow(c1);
    expect(cc.state("t1")).toBe("undoable");
    expect(commits.length).toBe(0);
    cc.commitNow(c2);
    cc.commitNow(c2);
    expect(commits.length).toBe(1);
  });
  it("a tick on an id committed with commitNow does nothing", () => {
    const { cc, commits, fireAll } = setup();
    cc.commitNow(c1);
    cc.tick(c1);
    fireAll();
    expect(commits.length).toBe(1);
    expect(cc.state("t1")).toBe("saving");
  });
  it("a failed commitNow clears the id", async () => {
    const { cc, commits } = setup();
    cc.commitNow(c1);
    commits[0]!.reject(new Error("x"));
    await tick();
    expect(cc.state("t1")).toBeNull();
  });
});
