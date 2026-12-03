import { describe, expect, mock, test } from "bun:test";
import { utcTimestamp, type ChoreCompletion } from "@flocknerd/shared";
import { commitCompletion, type ChoreCommitDeps } from "./chore-commit";

type Task = { id: string; completed: boolean | null; completedAt: string | null };
type Flock = { id: string; tasks: Task[] };

const C: ChoreCompletion = { id: "t1", flockId: "f1", recurrence: "weekly" };
const NOW = new Date(Date.UTC(2026, 11, 3, 15, 30, 0));

const flock = (): Flock => ({
  id: "f1",
  tasks: [
    { id: "t1", completed: false, completedAt: null },
    { id: "t2", completed: false, completedAt: null },
  ],
});

type Update = Parameters<ChoreCommitDeps["setFlockData"]>[1];

function deps(overrides: {
  markComplete?: ChoreCommitDeps["markComplete"];
  invalidateFlock?: ChoreCommitDeps["invalidateFlock"];
} = {}) {
  const updates: Update[] = [];
  const d = {
    markComplete: mock(overrides.markComplete ?? (async () => ({ completedAt: "2026-12-03 15:00:00.000" }))),
    setFlockData: mock((flockId: string, update: Update) => {
      expect(flockId).toBe("f1");
      updates.push(update);
    }),
    invalidateFlock: mock(overrides.invalidateFlock ?? (async () => undefined)),
    markCommitted: mock((_id: string, _flockId: string) => {}),
    onError: mock(() => {}),
    now: () => NOW,
  } satisfies ChoreCommitDeps;
  return { d, updates };
}

describe("commitCompletion", () => {
  test("success: the saved completion goes into the cached flock, then it is marked committed and refetched", async () => {
    const { d, updates } = deps();
    await commitCompletion(C, d);
    expect(d.markComplete).toHaveBeenCalledTimes(1);
    expect(d.markComplete).toHaveBeenCalledWith({ id: "t1", recurrence: "weekly" });
    expect(d.setFlockData).toHaveBeenCalledTimes(1);
    const next = updates[0]!<Flock>(flock());
    expect(next!.tasks).toEqual([
      { id: "t1", completed: true, completedAt: "2026-12-03 15:00:00.000" },
      { id: "t2", completed: false, completedAt: null },
    ]);
    expect(updates[0]!<Flock>(undefined)).toBeUndefined();
    expect(d.markCommitted).toHaveBeenCalledWith("t1", "f1");
    expect(d.invalidateFlock).toHaveBeenCalledWith("f1");
    expect(d.onError).not.toHaveBeenCalled();
  });

  test("a failed refetch after a successful save keeps the chore done and reports nothing", async () => {
    const { d } = deps({ invalidateFlock: () => Promise.reject(new Error("offline")) });
    await expect(commitCompletion(C, d)).resolves.toBeUndefined();
    expect(d.onError).not.toHaveBeenCalled();
    expect(d.markCommitted).toHaveBeenCalledTimes(1);
    // Let the swallowed rejection settle; an unhandled rejection would fail the run.
    await new Promise((r) => setTimeout(r, 0));
  });

  test("a failed save reports once and rejects, touching nothing", async () => {
    const { d } = deps({ markComplete: () => Promise.reject(new Error("500")) });
    await expect(commitCompletion(C, d)).rejects.toThrow("500");
    expect(d.onError).toHaveBeenCalledTimes(1);
    expect(d.setFlockData).not.toHaveBeenCalled();
    expect(d.markCommitted).not.toHaveBeenCalled();
    expect(d.invalidateFlock).not.toHaveBeenCalled();
  });

  test("no completedAt in the response: now, as a UTC timestamp", async () => {
    const { d, updates } = deps({ markComplete: async () => undefined });
    await commitCompletion(C, d);
    expect(updates[0]!<Flock>(flock())!.tasks[0]!.completedAt).toBe(utcTimestamp(NOW));

    const nullCase = deps({ markComplete: async () => ({ completedAt: null }) });
    await commitCompletion(C, nullCase.d);
    expect(nullCase.updates[0]!<Flock>(flock())!.tasks[0]!.completedAt).toBe(utcTimestamp(NOW));
  });
  test("a failed save reports through onError before the returned promise rejects", async () => {
    const order: string[] = [];
    const { d } = deps({ markComplete: () => Promise.reject(new Error("offline")) });
    d.onError.mockImplementation(() => {
      order.push("onError");
    });
    const run = commitCompletion(C, d).catch(() => {
      order.push("rejected");
    });
    await run;
    expect(order).toEqual(["onError", "rejected"]);
  });
});
