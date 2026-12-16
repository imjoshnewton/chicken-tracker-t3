import { describe, expect, it } from "bun:test";
import {
  breedDraftFrom,
  breedInitials,
  breedSavePayload,
  displayableImage,
  flockBreedRows,
  flockSavePayload,
  flockStripItems,
  recurringChores,
  summaryLinkView,
  type BreedFormBreed,
  type FlockBreed,
} from "./flock";
import { dailyTarget } from "../stats";
import { formatTarget } from "./money";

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
  it("shows a placeholder target while latitude loads", () => {
    const items = flockStripItems([breed({ id: "a", count: 6, averageProduction: 0.75 })], "2026-06-21", null);
    expect(items.map(i => i.value)).toEqual(["6", "1", "…"]);
  });
  it("shows birds, breeds and daily target", () => {
    const items = flockStripItems([
      breed({ id: "a", count: 6, averageProduction: 0.75 }),
      breed({ id: "b", count: 5, averageProduction: 0.9 }),
      breed({ id: "c", count: 5, averageProduction: 0.6 }),
      breed({ id: "d", count: 9, deleted: true }),
    ], "2026-06-21", 40);
    expect(items.map(i => i.value)).toEqual(["16", "3", "12"]);
    expect(items.map(i => i.label)).toEqual(["Birds", "Breeds", "Today's target"]);
    expect(items[2]!.tone).toBe("action");
  });
  it("matches the flat target at midsummer and is lower in February", () => {
    const live = [breed({ id: "a", count: 6, averageProduction: 0.75 }), breed({ id: "b", count: 5, averageProduction: 0.9 })];
    expect(flockStripItems(live, "2026-06-21", 40)[2]).toEqual({
      label: "Today's target",
      value: formatTarget(dailyTarget(live)),
      tone: "action",
    });
    const feb = Number(flockStripItems(live, "2026-02-01", 40.4)[2]!.value);
    expect(feb).toBeLessThan(Number(formatTarget(dailyTarget(live))));
  });
  it("dashes the target with no breeds", () => {
    expect(flockStripItems([], "2026-06-21", 40).map(i => i.value)).toEqual(["0", "0", "–"]);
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

describe("breedDraftFrom / breedSavePayload", () => {
  const b: BreedFormBreed = {
    id: "b1",
    name: "Henrietta",
    breed: "Rhode Island Red",
    description: "Lays brown eggs",
    count: 6,
    averageProduction: 0.75,
    imageUrl: "https://x/b.jpg",
  };

  it("opening and saving an existing breed unchanged keeps its description", () => {
    expect(breedSavePayload(breedDraftFrom(b), b, "f1").description).toBe("Lays brown eggs");
  });

  it("accepts a FlockBreed as the form's breed (the Flock screen's call)", () => {
    const fb: FlockBreed = breed({ id: "b2", description: "Quiet", deleted: false });
    const asForm: BreedFormBreed = fb;
    expect(breedDraftFrom(asForm).description).toBe("Quiet");
    expect(breedSavePayload(breedDraftFrom(fb), fb, "f1")).toMatchObject({ id: "b2", flockId: "f1" });
  });

  it("starts empty for a new breed", () => {
    expect(breedDraftFrom(undefined)).toEqual({ name: "", breed: "", description: "", count: 0, averageProduction: 0 });
  });

  it("fills a null name and description with empty strings", () => {
    const draft = breedDraftFrom({ name: null, breed: "Silkie", description: null, count: 2, averageProduction: 0.4 });
    expect(draft).toEqual({ name: "", breed: "Silkie", description: "", count: 2, averageProduction: 0.4 });
  });

  it("creates without an imageUrl and with the flock id", () => {
    const payload = breedSavePayload(
      { name: " Hen ", breed: " Silkie ", description: " Fluffy ", count: 3, averageProduction: 0.5 },
      null,
      "f1",
    );
    expect(payload).toEqual({
      name: "Hen",
      breed: "Silkie",
      description: "Fluffy",
      count: 3,
      averageProduction: 0.5,
      flockId: "f1",
    });
    expect("imageUrl" in payload).toBe(false);
  });

  it("updates with the existing photo URL unchanged", () => {
    const payload = breedSavePayload(breedDraftFrom(b), b, "f1");
    expect(payload).toEqual({
      id: "b1",
      name: "Henrietta",
      breed: "Rhode Island Red",
      description: "Lays brown eggs",
      count: 6,
      averageProduction: 0.75,
      imageUrl: "https://x/b.jpg",
      flockId: "f1",
    });
  });

  it("keeps a stored local file URI as it is", () => {
    expect(breedSavePayload(breedDraftFrom(b), { id: "b1", imageUrl: "file:///local.jpg" }, "f1")).toMatchObject({
      imageUrl: "file:///local.jpg",
    });
  });

  it("sends an empty imageUrl when the breed has no photo", () => {
    expect(breedSavePayload(breedDraftFrom(b), { id: "b1", imageUrl: null }, "f1")).toMatchObject({ imageUrl: "" });
  });

  it("trims names; a blank name on an update is null", () => {
    const draft = { ...breedDraftFrom(b), name: "  Henny  ", breed: "  Barred Rock " };
    expect(breedSavePayload(draft, b, "f1")).toMatchObject({ name: "Henny", breed: "Barred Rock" });
    expect(breedSavePayload({ ...draft, name: "   " }, b, "f1")).toMatchObject({ name: null });
  });
});

describe("flockSavePayload", () => {
  it("trims text and sends the stored imageUrl unchanged", () => {
    expect(
      flockSavePayload(
        { name: "  Backyard  ", description: " Our hens ", type: "ducks", zip: "15301" },
        { id: "f1", imageUrl: "file:///local.jpg" },
      ),
    ).toEqual({
      id: "f1",
      name: "Backyard",
      description: "Our hens",
      type: "ducks",
      imageUrl: "file:///local.jpg",
      zip: "15301",
    });
  });

  it("keeps an https photo and a missing photo as they are", () => {
    expect(flockSavePayload({ name: "A", description: "", type: "chickens", zip: "" }, { id: "f1", imageUrl: "https://x/f.jpg" }).imageUrl).toBe(
      "https://x/f.jpg",
    );
    expect(flockSavePayload({ name: "A", description: "", type: "chickens", zip: "" }, { id: "f1", imageUrl: null }).imageUrl).toBeNull();
  });
});
