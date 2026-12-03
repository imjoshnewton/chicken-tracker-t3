import { describe, expect, it } from "bun:test";
import {
  breedInitials,
  displayableImage,
  flockBreedRows,
  flockStripItems,
  recurringChores,
  summaryLinkView,
  type FlockBreed,
} from "./flock";

const breed = (over: Partial<FlockBreed> & { id: string }): FlockBreed => ({
  name: null,
  breed: "Rhode Island Red",
  description: null,
  count: 1,
  averageProduction: 0.75,
  imageUrl: null,
  deleted: false,
  ...over,
});

describe("displayableImage", () => {
  it("keeps http(s) urls only", () => {
    expect(displayableImage("https://x/y.jpg")).toBe("https://x/y.jpg");
    expect(displayableImage("http://x/y.jpg")).toBe("http://x/y.jpg");
    expect(displayableImage("file:///var/a.jpg")).toBeNull();
    expect(displayableImage("")).toBeNull();
    expect(displayableImage(null)).toBeNull();
    expect(displayableImage(undefined)).toBeNull();
  });
});

describe("breedInitials", () => {
  it("uses first and last words, or two letters of one word", () => {
    expect(breedInitials("Rhode Island Red")).toBe("RR");
    expect(breedInitials("Barred Rock")).toBe("BR");
    expect(breedInitials("Silkie")).toBe("SI");
    expect(breedInitials("  ")).toBe("?");
    expect(breedInitials("")).toBe("?");
  });
});

describe("flockBreedRows", () => {
  const breeds = [
    breed({ id: "a", count: 6, averageProduction: 0.75 }),
    breed({ id: "b", name: "Barred Rock", breed: "Barred Rock", count: 5, averageProduction: 0.9 }),
    breed({ id: "c", name: "", breed: "Easter Egger", count: 5, averageProduction: 0.6, imageUrl: "file://x.jpg" }),
    breed({ id: "d", count: 2, deleted: true }),
  ];
  const rates = [
    { breedId: "a", total: 102 },
    { breedId: "b", total: 84 },
    { breedId: "c", total: 63 },
    { breedId: "d", total: 10 },
  ];
  it("builds rows for non-deleted breeds", () => {
    const rows = flockBreedRows(breeds, rates, 30);
    expect(rows.map(r => r.id)).toEqual(["a", "b", "c"]);
    expect(rows.map(r => r.meta)).toEqual(["6 hens · 3.4 eggs a day", "5 hens · 2.8 eggs a day", "5 hens · 2.1 eggs a day"]);
    expect(rows.map(r => r.tone)).toEqual(["warm", "primary", "action"]);
    expect(rows[2]!.label).toBe("Easter Egger");
    expect(rows[2]!.imageUrl).toBeNull();
    expect(rows[0]!.initials).toBe("RR");
    expect(rows[0]!.accessibilityLabel).toBe("Rhode Island Red, 6 hens · 3.4 eggs a day. Edit breed");
    expect(rows[0]!.breed).toBe(breeds[0]!);
  });
  it("omits rates while loading, and singular hen", () => {
    expect(flockBreedRows(breeds, null, 30)[0]!.meta).toBe("6 hens");
    expect(flockBreedRows([breed({ id: "x", count: 1 })], null, 30)[0]!.meta).toBe("1 hen");
  });
  it("uses 0 for a breed with no eggs and cycles tones", () => {
    const many = ["1", "2", "3", "4"].map(id => breed({ id }));
    const rows = flockBreedRows(many, [], 30);
    expect(rows[0]!.meta).toBe("1 hen · 0.0 eggs a day");
    expect(rows[3]!.tone).toBe("warm");
  });
  it("keeps https images", () => {
    expect(flockBreedRows([breed({ id: "x", imageUrl: "https://i/x.png" })], null, 30)[0]!.imageUrl).toBe("https://i/x.png");
  });
});

describe("flockStripItems", () => {
  it("shows birds, breeds and daily target", () => {
    const items = flockStripItems([
      breed({ id: "a", count: 6, averageProduction: 0.75 }),
      breed({ id: "b", count: 5, averageProduction: 0.9 }),
      breed({ id: "c", count: 5, averageProduction: 0.6 }),
      breed({ id: "d", count: 9, deleted: true }),
    ]);
    expect(items.map(i => i.value)).toEqual(["16", "3", "12"]);
    expect(items.map(i => i.label)).toEqual(["Birds", "Breeds", "Daily target"]);
    expect(items[2]!.tone).toBe("action");
  });
  it("dashes the target with no breeds", () => {
    expect(flockStripItems([]).map(i => i.value)).toEqual(["0", "0", "–"]);
  });
});

describe("recurringChores", () => {
  const t = (id: string, title: string, recurrence: string | null, completed = false, dueDate: string | null = null) => ({
    id,
    title,
    recurrence,
    completed,
    dueDate,
  });
  it("keeps open recurring tasks, ordered by due date then title", () => {
    const out = recurringChores([
      t("1", "Never", "never"),
      t("2", "Empty", ""),
      t("3", "Null", null),
      t("4", "Done", "daily", true),
      t("5", "Water", "daily", false, "2026-12-05 00:00:00"),
      t("6", "Coop", "fortnightly", false, "2026-12-04 00:00:00"),
      t("7", "Anytime B", "weekly"),
      t("8", "Anytime A", "weekly"),
    ]);
    expect(out.map(c => c.id)).toEqual(["6", "5", "8", "7"]);
    expect(out[0]!.recurrenceLabel).toBe("Fortnightly");
    expect(out[1]!.recurrenceLabel).toBe("Daily");
  });
});

describe("summaryLinkView", () => {
  it("reads the month's totals", () => {
    expect(summaryLinkView("2026-11", { totalEggs: 248, totalSpent: 71 })).toEqual({
      title: "November summary",
      meta: "248 eggs · $71 spent",
      accessibilityLabel: "November summary, 248 eggs · $71 spent",
    });
  });
  it("has no meta while loading, and singular egg", () => {
    expect(summaryLinkView("2026-11", null).meta).toBeNull();
    expect(summaryLinkView("2026-11", null).accessibilityLabel).toBe("November summary");
    expect(summaryLinkView("2026-11", { totalEggs: 1, totalSpent: 0 }).meta).toBe("1 egg · $0 spent");
  });
});
