import { describe, expect, test } from "bun:test";
import { flockTypeOptions } from "../constants";
import type { FlockBreed } from "./flock";
import {
  BREED_FORM_MESSAGES,
  breedFormFrom,
  breedStoredRate,
  breedSubmission,
  editYearText,
  flockTypeChoices,
  type BreedFormState,
} from "./breed-form";

function breed(over: Partial<FlockBreed> = {}): FlockBreed {
  return {
    id: "b1",
    name: "Henrietta",
    breed: "Barred Rock",
    description: "Calm",
    count: 4,
    averageProduction: 0.7,
    imageUrl: "https://firebasestorage.googleapis.com/b",
    deleted: false,
    ...over,
  };
}

describe("flockTypeChoices", () => {
  test("the standard types for a known, empty or missing stored type", () => {
    const standard = flockTypeChoices(null).map((t) => t.value);
    expect(standard).toEqual(["chickens", "ducks", "quail", "other"]);
    expect(flockTypeChoices("").map((t) => t.value)).toEqual(standard);
    expect(flockTypeChoices("ducks").map((t) => t.value)).toEqual(standard);
  });
  test("an unknown stored type is an extra chip, labelled as stored", () => {
    const choices = flockTypeChoices("Backyard flock");
    expect(choices).toHaveLength(5);
    expect(choices[4]).toEqual({ value: "Backyard flock", label: "Backyard flock" });
  });
});

describe("breedFormFrom / editYearText / breedSubmission", () => {
  const NEW: BreedFormState = {
    name: "",
    breed: " Barred Rock ",
    description: "",
    countText: "5",
    yearText: "256",
    yearEdited: true,
  };

  test("a new breed starts empty", () => {
    expect(breedFormFrom()).toEqual({
      name: "",
      breed: "",
      description: "",
      countText: "",
      yearText: "",
      yearEdited: false,
    });
  });

  test("an existing breed prefills eggs per year", () => {
    expect(breedFormFrom(breed())).toEqual({
      name: "Henrietta",
      breed: "Barred Rock",
      description: "Calm",
      countText: "4",
      yearText: "256",
      yearEdited: false,
    });
  });

  test("a new breed creates without an imageUrl key", () => {
    const r = breedSubmission(NEW, null, "f1", null);
    expect(r).toEqual({
      ok: true,
      input: { name: "", breed: "Barred Rock", description: "", count: 5, averageProduction: 256 / 365, flockId: "f1" },
    });
    expect(r.ok && "imageUrl" in r.input).toBe(false);
  });

  test("a new breed with an upload sends it", () => {
    const r = breedSubmission(NEW, null, "f1", "https://firebasestorage.googleapis.com/u");
    expect(r.ok && (r.input as { imageUrl?: string }).imageUrl).toBe("https://firebasestorage.googleapis.com/u");
  });

  test("a new breed parses its field even when untouched", () => {
    const r = breedSubmission({ ...NEW, yearText: "250–300", yearEdited: false }, null, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(275 / 365);
  });

  test("an edit with the name cleared sends null and keeps the stored photo", () => {
    const b = breed();
    const r = breedSubmission({ ...breedFormFrom(b), name: "  " }, b, "f1", null);
    expect(r.ok && r.input).toEqual({
      id: "b1",
      name: null,
      breed: "Barred Rock",
      description: "Calm",
      count: 4,
      averageProduction: 0.7,
      imageUrl: "https://firebasestorage.googleapis.com/b",
      flockId: "f1",
    });
  });

  test("an edit with an upload sends the uploaded URL", () => {
    const b = breed();
    const r = breedSubmission(breedFormFrom(b), b, "f1", "https://firebasestorage.googleapis.com/new");
    expect(r.ok && (r.input as { imageUrl: string }).imageUrl).toBe("https://firebasestorage.googleapis.com/new");
  });

  test("hens must be a whole number of up to three digits", () => {
    for (const countText of ["", "-1", "2.5", "1000", "abc"]) {
      expect(breedSubmission({ ...NEW, countText }, null, "f1", null)).toEqual({ ok: false, error: "count" });
    }
    const r = breedSubmission({ ...NEW, countText: "0" }, null, "f1", null);
    expect(r.ok && r.input.count).toBe(0);
  });

  test("bad eggs per year is a rate error", () => {
    for (const yearText of ["", "abc", "400", "300–250"]) {
      expect(breedSubmission({ ...NEW, yearText }, null, "f1", null)).toEqual({ ok: false, error: "rate" });
    }
  });

  test("an untouched field keeps the stored rate exactly", () => {
    for (const [rate, shown] of [
      [0.7, "256"],
      [0.55, "201"],
      [5, "1825"],
    ] as const) {
      const b = breed({ averageProduction: rate });
      const form = breedFormFrom(b);
      expect(form.yearText).toBe(shown);
      const r = breedSubmission(form, b, "f1", null);
      expect(r.ok && r.input.averageProduction).toBe(rate);
    }
  });

  test("adding only spaces does not count as an edit", () => {
    const b = breed();
    const form = editYearText(breedFormFrom(b), "256 ", "256");
    expect(form.yearText).toBe("256 ");
    expect(form.yearEdited).toBe(false);
    const r = breedSubmission(form, b, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(0.7);
  });

  test("a changed value is parsed", () => {
    const b = breed();
    const r = breedSubmission(editYearText(breedFormFrom(b), "260", "256"), b, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(260 / 365);
  });

  test("deleting and retyping the same value counts as edited (sticky)", () => {
    const b = breed();
    const cleared = editYearText(breedFormFrom(b), "", "256");
    expect(cleared.yearEdited).toBe(true);
    const back = editYearText(cleared, "256", "256");
    expect(back.yearEdited).toBe(true);
    const r = breedSubmission(back, b, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(256 / 365);
  });

  test("a legacy over-range rate is kept untouched but refused once retyped", () => {
    const b = breed({ averageProduction: 5 });
    const form = breedFormFrom(b);
    const kept = breedSubmission(form, b, "f1", null);
    expect(kept.ok && kept.input.averageProduction).toBe(5);
    const retyped = editYearText(editYearText(form, "", "1825"), "1825", "1825");
    expect(breedSubmission(retyped, b, "f1", null)).toEqual({ ok: false, error: "rate" });
  });

  test("the breed is required", () => {
    expect(breedSubmission({ ...NEW, breed: "" }, null, "f1", null)).toEqual({ ok: false, error: "breed" });
    expect(breedSubmission({ ...NEW, breed: "   " }, null, "f1", null)).toEqual({ ok: false, error: "breed" });
  });

  test("text fields over 255 characters are refused", () => {
    expect(breedSubmission({ ...NEW, name: "x".repeat(256) }, null, "f1", null)).toEqual({ ok: false, error: "long" });
    expect(breedSubmission({ ...NEW, breed: "x".repeat(256) }, null, "f1", null)).toEqual({ ok: false, error: "long" });
    expect(breedSubmission({ ...NEW, description: "x".repeat(256) }, null, "f1", null)).toEqual({
      ok: false,
      error: "long",
    });
  });
});


describe("eggs per year, stored rate", () => {
  const blank = (yearText: string): BreedFormState => ({
    name: "",
    breed: "Barred Rock",
    description: "",
    countText: "3",
    yearText,
    yearEdited: true,
  });
  const rateOf = (yearText: string) => {
    const r = breedSubmission(blank(yearText), null, "f1", null);
    return r.ok ? (r.input as { averageProduction: number }).averageProduction : r;
  };

  test("a new breed parses the text", () => {
    expect(rateOf("280")).toBe(280 / 365);
    for (const t of ["250-300", "250–300", "250 to 300"]) expect(rateOf(t)).toBe(275 / 365);
    for (const t of ["300-250", "400", ""]) expect(rateOf(t)).toEqual({ ok: false, error: "rate" });
  });

  test("an existing breed keeps its stored rate exactly until edited", () => {
    const existing = breed({ averageProduction: 0.7 });
    const initial = "256";
    const rate = (s: BreedFormState) => {
      const r = breedSubmission(s, existing, "f1", null);
      return r.ok ? (r.input as { averageProduction: number }).averageProduction : null;
    };
    const opened = breedFormFrom(existing);
    expect(rate(opened)).toBe(0.7);
    expect(breedStoredRate(opened, existing)).toBe(0.7);

    const same = editYearText(opened, "256", initial);
    expect(rate(same)).toBe(0.7);
    expect(breedStoredRate(same, existing)).toBe(0.7);

    const edited = editYearText(opened, "300", initial);
    expect(breedStoredRate(edited, existing)).toBe(300 / 365);
    const back = editYearText(edited, "256", initial);
    expect(rate(back)).toBe(256 / 365);
    expect(breedStoredRate(back, existing)).toBe(256 / 365);

    expect(breedStoredRate(editYearText(opened, "abc", initial), existing)).toBeNull();
  });

  test("a new breed has no stored rate", () => {
    expect(breedStoredRate(blank("280"), null)).toBeNull();
  });

  test("messages", () => {
    expect(BREED_FORM_MESSAGES.rate).toBe("Enter eggs per year, like 280 or 250–300.");
    expect(BREED_FORM_MESSAGES.long).toBe("Keep each field under 255 characters.");
  });
});
