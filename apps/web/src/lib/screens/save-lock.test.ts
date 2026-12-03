import { describe, expect, test } from "bun:test";
import { acquireSave, canSwitchSegment, releaseSave } from "./save-lock";

describe("dialog save lock", () => {
  test("a free lock is taken by the first form to save", () => {
    expect(acquireSave(null, "expense")).toEqual({ ok: true, holder: "expense" });
  });

  test("while one form saves, the other can't start a save", () => {
    expect(acquireSave("expense", "chore")).toEqual({ ok: false, holder: "expense" });
    expect(acquireSave("chore", "expense")).toEqual({ ok: false, holder: "chore" });
  });

  test("the holder can't take it twice", () => {
    expect(acquireSave("chore", "chore")).toEqual({ ok: false, holder: "chore" });
  });

  test("only the holder releases it", () => {
    expect(releaseSave("expense", "expense")).toBeNull();
    expect(releaseSave("expense", "chore")).toBe("expense");
    expect(releaseSave(null, "chore")).toBeNull();
  });

  test("the segment switches only when no save is in flight", () => {
    expect(canSwitchSegment(null)).toBe(true);
    expect(canSwitchSegment("expense")).toBe(false);
    expect(canSwitchSegment("chore")).toBe(false);
  });
});
