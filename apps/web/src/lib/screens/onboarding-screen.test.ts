import { describe, expect, test } from "bun:test";
import { createStepSubmitter, shouldFocusHeading, summaryFlockView, type StepResult } from "./onboarding-screen";

function deferred() {
  let resolve: (r: StepResult) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<StepResult>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function counters() {
  return { send: 0, success: 0, failure: 0 };
}

describe("createStepSubmitter", () => {
  test("a second run while the first is pending doesn't send again", async () => {
    const s = createStepSubmitter();
    const d = deferred();
    const c = counters();
    const send = () => {
      c.send += 1;
      return d.promise;
    };
    const first = s.run(send, () => (c.success += 1), () => (c.failure += 1));
    const second = s.run(send, () => (c.success += 1), () => (c.failure += 1));
    expect(c.send).toBe(1);
    expect(s.pending()).toBe(true);
    expect(s.locked()).toBe(true);
    d.resolve({ ok: true });
    await first;
    await second;
    expect(c.success).toBe(1);
  });

  test("after a success it stays locked: no re-send while navigation is delayed", async () => {
    const s = createStepSubmitter();
    const c = counters();
    const send = () => {
      c.send += 1;
      return Promise.resolve<StepResult>({ ok: true });
    };
    await s.run(send, () => (c.success += 1), () => (c.failure += 1));
    expect(c.success).toBe(1);
    expect(s.pending()).toBe(false);
    expect(s.locked()).toBe(true);
    await s.run(send, () => (c.success += 1), () => (c.failure += 1));
    expect(c.send).toBe(1);
    expect(c.success).toBe(1);
    expect(s.locked()).toBe(true);
  });

  test("a failed result unlocks and calls onFailure, so the next run sends again", async () => {
    const s = createStepSubmitter();
    const c = counters();
    const results: StepResult[] = [{ ok: false }, { ok: true }];
    const send = () => {
      const r = results[c.send] ?? { ok: false };
      c.send += 1;
      return Promise.resolve(r);
    };
    await s.run(send, () => (c.success += 1), () => (c.failure += 1));
    expect(c.failure).toBe(1);
    expect(c.success).toBe(0);
    expect(s.locked()).toBe(false);
    expect(s.pending()).toBe(false);
    await s.run(send, () => (c.success += 1), () => (c.failure += 1));
    expect(c.send).toBe(2);
    expect(c.success).toBe(1);
  });

  test("a rejected send unlocks and calls onFailure", async () => {
    const s = createStepSubmitter();
    const d = deferred();
    const c = counters();
    const run = s.run(
      () => d.promise,
      () => (c.success += 1),
      () => (c.failure += 1),
    );
    d.reject(new Error("network"));
    await run;
    expect(c.failure).toBe(1);
    expect(c.success).toBe(0);
    expect(s.locked()).toBe(false);
    expect(s.pending()).toBe(false);
  });

  test("locks synchronously, before any await", () => {
    const s = createStepSubmitter();
    const d = deferred();
    const seen = { lockedWhenSent: false };
    void s.run(
      () => {
        seen.lockedWhenSent = s.locked();
        return d.promise;
      },
      () => undefined,
      () => undefined,
    );
    expect(s.locked()).toBe(true);
    expect(seen.lockedWhenSent).toBe(true);
    d.resolve({ ok: false });
  });
});

describe("shouldFocusHeading", () => {
  test("not on first entry, only when the step changes", () => {
    expect(shouldFocusHeading(null, 3)).toBe(false);
    expect(shouldFocusHeading(3, 4)).toBe(true);
    expect(shouldFocusHeading(4, 3)).toBe(true);
    expect(shouldFocusHeading(3, 3)).toBe(false);
  });
});

describe("summaryFlockView", () => {
  test("the loaded flock wins over the draft", () => {
    expect(summaryFlockView({ name: "Main", type: null }, { name: "Draft" })).toEqual({ name: "Main", type: null });
  });

  test("a named draft is trimmed", () => {
    expect(summaryFlockView(null, { name: " Draft ", type: "ducks" })).toEqual({ name: "Draft", type: "ducks" });
    expect(summaryFlockView(null, { name: "Draft" })).toEqual({ name: "Draft", type: null });
  });

  test("no name, no flock", () => {
    expect(summaryFlockView(null, { type: "ducks" })).toBeNull();
    expect(summaryFlockView(null, { name: "  " })).toBeNull();
    expect(summaryFlockView(null, undefined)).toBeNull();
  });
});
