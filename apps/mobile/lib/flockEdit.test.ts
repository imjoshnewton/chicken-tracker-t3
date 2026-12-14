import { describe, expect, test } from "bun:test";

import { flockEditSubmission, zipLookupState, zipUnplaced } from "./flockEdit";

const flock = { id: "f1", imageUrl: "https://img/x.jpg" };
const draft = { name: " Hens ", description: "d", type: "chickens", zip: " 02134 " };

describe("flockEditSubmission", () => {
  test("sends the trimmed ZIP and the stored photo", () => {
    expect(flockEditSubmission(draft, flock, false)).toEqual({
      ok: true,
      input: { id: "f1", name: "Hens", description: "d", type: "chickens", imageUrl: "https://img/x.jpg", zip: "02134" },
    });
  });

  test("an empty ZIP is sent as empty (clears it)", () => {
    const r = flockEditSubmission({ ...draft, zip: "  " }, flock, false);
    expect(r.ok && r.input.zip).toBe("");
  });

  test("an invalid ZIP is refused", () => {
    expect(flockEditSubmission({ ...draft, zip: "0213" }, flock, false)).toEqual({ ok: false, error: "zip" });
    expect(flockEditSubmission({ ...draft, zip: "abcde" }, flock, false)).toEqual({ ok: false, error: "zip" });
  });

  test("omitZip sends no zip key, even for text that would not validate", () => {
    const r = flockEditSubmission({ ...draft, zip: "" }, flock, true);
    expect(r.ok && "zip" in r.input).toBe(false);
    expect(flockEditSubmission({ ...draft, zip: "bad" }, flock, true).ok).toBe(true);
  });
});

describe("zipLookupState", () => {
  test("loading until the lookup answers", () => {
    expect(zipLookupState({ storedZip: undefined, isError: false, touched: false })).toBe("loading");
  });
  test("failed only while untouched", () => {
    expect(zipLookupState({ storedZip: undefined, isError: true, touched: false })).toBe("failed");
    expect(zipLookupState({ storedZip: undefined, isError: true, touched: true })).toBe("ready");
  });
  test("ready once loaded or typed", () => {
    expect(zipLookupState({ storedZip: "", isError: false, touched: false })).toBe("ready");
    expect(zipLookupState({ storedZip: undefined, isError: false, touched: true })).toBe("ready");
  });
});

describe("zipUnplaced", () => {
  test("only a well-formed ZIP we have no latitude for", () => {
    expect(zipUnplaced("02134")).toBe(false);
    expect(zipUnplaced("")).toBe(false);
    expect(zipUnplaced("123")).toBe(false);
  });
});
