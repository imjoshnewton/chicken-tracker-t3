import { describe, expect, it } from "bun:test";
import { dailyTarget } from "../stats";
import { NO_VALUE } from "./money";
import {
  ONBOARDING_MAX_GROUPS,
  ONBOARDING_STEP_COUNT,
  PRIMARY_GOAL_OPTIONS,
  SETUP_INTENT_OPTIONS,
  blankGroupForm,
  clampOnboardingStep,
  editGroupYear,
  eggLogFormFrom,
  eggLogSubmission,
  flockStepSubmission,
  groupFormsFrom,
  groupFormsTotals,
  groupRowView,
  groupsSubmission,
  needsOnboarding,
  onboardingProgress,
  onboardingStepCopy,
  onboardingSummary,
  onboardingTotals,
  stepGroupCount,
  type EggLogForm,
  type GroupForm,
} from "./onboarding";

const TODAY = "2026-12-03";
const MIDSUMMER = "2026-06-21";

function keys() {
  let n = 0;
  return () => `k${++n}`;
}

function form(over: Partial<GroupForm> = {}): GroupForm {
  return { ...blankGroupForm("f"), breed: "Leghorn", countText: "4", yearText: "256", ...over };
}

function groupsOf(forms: GroupForm[]) {
  const r = groupsSubmission(forms);
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r.errors)}`);
  return r.groups;
}

function errorsOf(forms: GroupForm[]) {
  const r = groupsSubmission(forms);
  if (r.ok) throw new Error("expected errors");
  return r.errors;
}

describe("progress and copy", () => {
  it("constants", () => {
    expect(ONBOARDING_STEP_COUNT).toBe(5);
    expect(ONBOARDING_MAX_GROUPS).toBe(8);
  });
  it("onboardingProgress clamps and labels", () => {
    expect(onboardingProgress(3)).toEqual({
      step: 3,
      total: 5,
      label: "3 of 5",
      accessibleLabel: "Step 3 of 5",
      segments: [true, true, true, false, false],
    });
    expect(onboardingProgress(0).step).toBe(1);
    expect(onboardingProgress(0).segments).toEqual([true, false, false, false, false]);
    expect(onboardingProgress(9).step).toBe(5);
    expect(onboardingProgress(9).label).toBe("5 of 5");
  });
  it("onboardingStepCopy", () => {
    expect(onboardingStepCopy(1, null)).toEqual({
      title: "Welcome to FlockNerd",
      explanation: "Two quick questions, then we'll set up your first flock.",
      footnote: "You can change all of this later.",
      continueLabel: "Continue",
    });
    expect(onboardingStepCopy(2, null).title).toBe("Name your first flock");
    expect(onboardingStepCopy(3, "Main Coop").title).toBe("Who's in Main Coop?");
    expect(onboardingStepCopy(3, "  ").title).toBe("Who's in your flock?");
    expect(onboardingStepCopy(3, null).title).toBe("Who's in your flock?");
    expect(onboardingStepCopy(3, null).footnote).toBe("You can change breeds any time on the Flock page.");
    expect(onboardingStepCopy(4, null).title).toBe("Log your first eggs");
    expect(onboardingStepCopy(5, null).title).toBe("You're all set");
    expect(onboardingStepCopy(5, null).continueLabel).toBe("Go to Today");
    for (const s of [1, 2, 3, 4]) expect(onboardingStepCopy(s, null).continueLabel).toBe("Continue");
    expect(onboardingStepCopy(2, null).footnote).toBeNull();
    expect(onboardingStepCopy(5, null).footnote).toBeNull();
  });
  it("welcome options", () => {
    expect(SETUP_INTENT_OPTIONS.map((o) => o.value)).toEqual([
      "starting_fresh",
      "migrating_existing_records",
      "backfilling_recent_activity",
    ]);
    expect(SETUP_INTENT_OPTIONS[1]!.label).toBe("Bringing records from elsewhere");
    expect(PRIMARY_GOAL_OPTIONS.map((o) => o.label)).toEqual(["Tracking eggs", "Organizing my flock", "Planning chores"]);
  });
});

describe("needsOnboarding", () => {
  const none = { onboardingStartedAt: null, onboardingCompletedAt: null };
  const started = { onboardingStartedAt: "2026-12-01T10:00:00.000Z", onboardingCompletedAt: null };
  const flocks = (activeFlockIds: string[], onboardingFlockId: string | null = null) => ({
    activeFlockIds,
    onboardingFlockId,
  });
  it("a user with no active flock needs it, started or not", () => {
    expect(needsOnboarding(none, flocks([]))).toBe(true);
    expect(needsOnboarding(started, flocks([], "own"))).toBe(true);
  });
  it("a never-started user with active flocks is established", () => {
    expect(needsOnboarding(none, flocks(["a", "b"]))).toBe(false);
    expect(needsOnboarding(none, flocks(["own"], "own"))).toBe(false);
  });
  it("a started user whose only active flock is the onboarding's own resumes", () => {
    expect(needsOnboarding(started, flocks(["own"], "own"))).toBe(true);
    expect(needsOnboarding({ onboardingStartedAt: new Date("2026-12-01T10:00:00.000Z") }, flocks(["own"], "own"))).toBe(
      true,
    );
  });
  it("a started user who owns any other active flock is established", () => {
    expect(needsOnboarding(started, flocks(["own", "other"], "own"))).toBe(false);
    expect(needsOnboarding(started, flocks(["other"], "own"))).toBe(false);
  });
  it("a started user with active flocks but no onboarding flock is established", () => {
    expect(needsOnboarding(started, flocks(["a"]))).toBe(false);
    expect(needsOnboarding(started, flocks(["a"], ""))).toBe(false);
  });
  it("a completed user never needs it", () => {
    expect(needsOnboarding({ onboardingCompletedAt: "2026-12-01T10:00:00.000Z" }, flocks([]))).toBe(false);
    expect(
      needsOnboarding(
        { onboardingStartedAt: new Date("2026-12-01T10:00:00.000Z"), onboardingCompletedAt: new Date() },
        flocks(["own"], "own"),
      ),
    ).toBe(false);
  });
});

describe("clampOnboardingStep", () => {
  it("truncates fractions and keeps 1 to 5", () => {
    expect(clampOnboardingStep(2.5)).toBe(2);
    expect(clampOnboardingStep(4.99)).toBe(4);
    expect(clampOnboardingStep(0.5)).toBe(1);
    expect(clampOnboardingStep(-3)).toBe(1);
    expect(clampOnboardingStep(9)).toBe(5);
    expect(clampOnboardingStep(3)).toBe(3);
  });
  it("a non-finite step is 1", () => {
    for (const s of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(clampOnboardingStep(s)).toBe(1);
    }
  });
  it("progress and copy use it", () => {
    expect(onboardingProgress(2.5).label).toBe("2 of 5");
    expect(onboardingProgress(Number.NaN).step).toBe(1);
    expect(onboardingStepCopy(Number.NaN, null).title).toBe("Welcome to FlockNerd");
  });
});

describe("onboardingTotals", () => {
  it("leaves deleted breeds out", () => {
    const t = onboardingTotals([
      { count: 6, averageProduction: 0.8 },
      { count: 5, averageProduction: 0.7 },
      { count: 3, averageProduction: 0.6, deleted: true },
    ], MIDSUMMER);
    expect(t.birds).toBe(11);
    expect(t.items).toEqual([
      { label: "Birds", value: "11", highlight: false },
      { label: "Daily target", value: "8.3", highlight: true },
    ]);
  });
  it("shows a dash for no target", () => {
    const t = onboardingTotals([], MIDSUMMER);
    expect(t.target).toBe(0);
    expect(t.items).toEqual([
      { label: "Birds", value: "0", highlight: false },
      { label: "Daily target", value: NO_VALUE, highlight: true },
    ]);
  });
  it("equals the flat target at midsummer and is lower in February", () => {
    const breeds = [{ count: 6, averageProduction: 0.8 }];
    expect(onboardingTotals(breeds, MIDSUMMER).target).toBeCloseTo(dailyTarget(breeds), 10);
    expect(onboardingTotals(breeds, "2026-02-01").target).toBeLessThan(dailyTarget(breeds));
  });
});

describe("groupFormsFrom", () => {
  const rir = {
    id: "r",
    name: null,
    breed: "Rhode Island Red",
    description: null,
    count: 6,
    averageProduction: 0.8,
    deleted: false,
  };
  it("prefers saved groups", () => {
    const forms = groupFormsFrom(
      [{ id: "b1", name: "Girls", breed: "Leghorn", count: 4, averageProduction: 0.7 }],
      [rir],
      keys(),
    );
    expect(forms).toEqual([
      {
        key: "k1",
        id: "b1",
        name: "Girls",
        breed: "Leghorn",
        description: "",
        countText: "4",
        yearText: "256",
        yearInitial: "256",
        yearEdited: false,
        storedPerDay: 0.7,
      },
    ]);
  });
  it("falls back to non-deleted flock breeds", () => {
    const forms = groupFormsFrom([], [rir, { ...rir, id: "d", deleted: true }], keys());
    expect(forms).toHaveLength(1);
    expect(forms[0]).toMatchObject({ id: "r", name: "", breed: "Rhode Island Red", yearText: "292", countText: "6" });
  });
  it("falls back to one blank form", () => {
    expect(groupFormsFrom(undefined, null, keys())).toEqual([blankGroupForm("k1")]);
    expect(blankGroupForm("x")).toEqual({
      key: "x",
      id: null,
      name: "",
      breed: "",
      description: "",
      countText: "",
      yearText: "",
      yearInitial: "",
      yearEdited: false,
      storedPerDay: null,
    });
  });
});

describe("groupsSubmission", () => {
  const saved = () =>
    groupFormsFrom([{ id: "b1", name: "Girls", breed: "Leghorn", count: 4, averageProduction: 0.7 }], null, keys())[0]!;

  it("keeps a stored rate until the year is edited", () => {
    const f = saved();
    expect(groupsOf([f])[0]).toEqual({
      id: "b1",
      name: "Girls",
      breed: "Leghorn",
      description: "",
      count: 4,
      averageProduction: 0.7,
    });
    const same = editGroupYear(f, "256 ");
    expect(same.yearEdited).toBe(false);
    expect(groupsOf([same])[0]!.averageProduction).toBe(0.7);
    expect(groupsOf([editGroupYear(f, "260")])[0]!.averageProduction).toBe(260 / 365);
    const back = editGroupYear(editGroupYear(f, ""), "256");
    expect(back.yearEdited).toBe(true);
    expect(groupsOf([back])[0]!.averageProduction).toBe(256 / 365);
  });

  it("trims the count", () => {
    expect(groupsOf([form({ countText: " 5" })])[0]!.count).toBe(5);
    expect(groupsOf([form({ countText: "5 " })])[0]!.count).toBe(5);
  });

  it("names a group after its breed and omits a null id", () => {
    const g = groupsOf([{ ...blankGroupForm("n"), breed: " Barred Rock ", countText: "5", yearText: "250–300" }])[0]!;
    expect(g).toEqual({ name: "Barred Rock", breed: "Barred Rock", description: "", count: 5, averageProduction: 275 / 365 });
    expect("id" in g).toBe(false);
  });

  it("reports the first failing check per form", () => {
    expect(errorsOf([form({ breed: "" })])).toEqual([{ key: "f", field: "breed" }]);
    for (const countText of ["0", "", "2.5", "1000", "-1"]) {
      expect(errorsOf([form({ countText })])).toEqual([{ key: "f", field: "count" }]);
    }
    for (const yearText of ["", "abc", "400", "300–250"]) {
      expect(errorsOf([form({ yearText })])).toEqual([{ key: "f", field: "rate" }]);
    }
    expect(errorsOf([form({ breed: "x".repeat(121) })])).toEqual([{ key: "f", field: "long" }]);
    expect(errorsOf([form({ name: "x".repeat(121) })])).toEqual([{ key: "f", field: "long" }]);
    expect(groupsOf([form({ name: "x".repeat(120) })])[0]!.name).toHaveLength(120);
    expect(errorsOf([form({ description: "x".repeat(501) })])).toEqual([{ key: "f", field: "long" }]);
    expect(errorsOf([form({ key: "a", breed: "", countText: "0" }), form(), form({ key: "c", countText: "0" })])).toEqual([
      { key: "a", field: "breed" },
      { key: "c", field: "count" },
    ]);
    expect(groupsSubmission([])).toEqual({ ok: false, errors: [] });
  });
});

describe("groupFormsTotals", () => {
  it("counts invalid fields as zero", () => {
    const t = groupFormsTotals([
      form({ countText: "6", yearText: "292" }),
      form({ countText: "x", yearText: "256" }),
      form({ countText: "2", yearText: "abc" }),
    ], MIDSUMMER);
    expect(t.birds).toBe(8);
    expect(t.items[1]).toEqual({ label: "Daily target", value: "4.8", highlight: true });
  });
});

describe("first egg log", () => {
  const log = (over: Partial<EggLogForm> = {}): EggLogForm => ({
    mode: "log",
    date: TODAY,
    countText: "7",
    breedId: "b1",
    notes: " x ",
    ...over,
  });

  it("eggLogFormFrom", () => {
    expect(eggLogFormFrom(undefined, TODAY)).toEqual({ mode: "skip", date: TODAY, countText: "", breedId: "", notes: "" });
    expect(
      eggLogFormFrom({ skipped: false, date: "2026-12-01", count: 7, breedId: "b1", notes: "first" }, TODAY),
    ).toEqual({ mode: "log", date: "2026-12-01", countText: "7", breedId: "b1", notes: "first" });
    expect(eggLogFormFrom({ skipped: true }, TODAY).mode).toBe("skip");
    expect(eggLogFormFrom({ date: "2026-12-09" }, TODAY).date).toBe(TODAY);
    expect(eggLogFormFrom({ date: "garbage" }, TODAY).date).toBe(TODAY);
  });

  it("eggLogSubmission", () => {
    expect(eggLogSubmission(log({ mode: "skip", countText: "" }), TODAY, [])).toEqual({
      ok: true,
      input: { skipped: true },
    });
    expect(eggLogSubmission(log(), TODAY, ["b1"])).toEqual({
      ok: true,
      input: { skipped: false, date: TODAY, count: 7, breedId: "b1", notes: "x" },
    });
    const gone = eggLogSubmission(log({ breedId: "gone" }), TODAY, ["b1"]);
    expect(gone.ok && "breedId" in gone.input).toBe(false);
    expect(gone.ok).toBe(true);
    expect(eggLogSubmission(log({ date: "2026-12-04" }), TODAY, [])).toEqual({ ok: false, error: "future" });
    for (const date of ["", "12/01/2026"]) {
      expect(eggLogSubmission(log({ date }), TODAY, [])).toEqual({ ok: false, error: "date" });
    }
    for (const countText of ["0", "", "1000", "2.5"]) {
      expect(eggLogSubmission(log({ countText }), TODAY, [])).toEqual({ ok: false, error: "count" });
    }
    expect(eggLogSubmission(log({ notes: "x".repeat(501) }), TODAY, [])).toEqual({ ok: false, error: "long" });
  });
});

describe("flockStepSubmission", () => {
  it("trims and validates", () => {
    expect(flockStepSubmission({ name: "  Coop ", description: " x ", type: "ducks" })).toEqual({
      ok: true,
      input: { name: "Coop", description: "x", type: "ducks" },
    });
    expect(flockStepSubmission({ name: "  ", description: "", type: "" })).toEqual({ ok: false, error: "name" });
    expect(flockStepSubmission({ name: "x".repeat(121), description: "", type: "" })).toEqual({
      ok: false,
      error: "long",
    });
    expect(flockStepSubmission({ name: "Coop", description: "x".repeat(501), type: "" })).toEqual({
      ok: false,
      error: "long",
    });
  });
});

describe("onboardingSummary", () => {
  const breed = (name: string | null, b: string, count: number, deleted = false) => ({
    name,
    breed: b,
    count,
    averageProduction: 0.7,
    deleted,
  });
  it("summarises flock, breeds and first log", () => {
    expect(
      onboardingSummary({
        flock: { name: "Main Coop", type: "ducks" },
        breeds: [breed("Girls", "Leghorn", 4), breed(null, "Rhode Island Red", 2), breed("Gone", "Silkie", 9, true)],
        firstEggLog: { skipped: false, date: "2026-12-01", count: 7 },
      }),
    ).toEqual([
      { kind: "flock", label: "Flock", value: "Main Coop", detail: "Ducks" },
      { kind: "breeds", label: "Breeds", value: "2 breeds · 6 birds", detail: "Girls, Rhode Island Red" },
      { kind: "firstLog", label: "First log", value: "7 eggs", detail: "Tue, Dec 1" },
    ]);
  });
  it("a first log with a bad date has no detail line", () => {
    for (const date of ["12/01/2026", "2026-13-01", "", undefined]) {
      const rows = onboardingSummary({ flock: null, breeds: [], firstEggLog: { skipped: false, date, count: 3 } });
      expect(rows[2]).toEqual({ kind: "firstLog", label: "First log", value: "3 eggs", detail: null });
    }
  });
  it("uses singulars and fallbacks", () => {
    const one = onboardingSummary({
      flock: { name: "Coop", type: "Backyard flock" },
      breeds: [breed("Hen", "Leghorn", 1)],
      firstEggLog: { skipped: false, date: "2026-12-01", count: 1 },
    });
    expect(one[0]!.detail).toBe("Backyard flock");
    expect(one[1]!.value).toBe("1 breed · 1 bird");
    expect(one[2]!.value).toBe("1 egg");

    const empty = onboardingSummary({ flock: null, breeds: [], firstEggLog: undefined });
    expect(empty).toEqual([
      { kind: "flock", label: "Flock", value: "Not set up", detail: null },
      { kind: "breeds", label: "Breeds", value: "None yet", detail: null },
      { kind: "firstLog", label: "First log", value: "Not added", detail: null },
    ]);

    const skipped = onboardingSummary({ flock: { name: "Coop", type: null }, breeds: [], firstEggLog: { skipped: true } });
    expect(skipped[0]!.detail).toBeNull();
    expect(skipped[2]).toEqual({ kind: "firstLog", label: "First log", value: "Skipped", detail: null });
  });
});

describe("groupRowView", () => {
  const f = (over: Partial<GroupForm>): GroupForm => ({ ...blankGroupForm("k"), ...over });

  it("title is the name, else the breed, else New breed", () => {
    expect(groupRowView(f({ name: " Henrietta ", breed: "Barred Rock" })).title).toBe("Henrietta");
    expect(groupRowView(f({ breed: " Barred Rock " })).title).toBe("Barred Rock");
    expect(groupRowView(f({})).title).toBe("New breed");
  });

  it("subtitle shows the rate, the stored rate included", () => {
    expect(groupRowView(f({ storedPerDay: 0.7 })).subtitle).toBe("≈ 256 eggs a year each");
    expect(groupRowView(f({ yearText: "280", yearEdited: true })).subtitle).toBe("≈ 280 eggs a year each");
  });

  it("an invalid or empty rate asks for one", () => {
    expect(groupRowView(f({ yearText: "400", yearEdited: true })).subtitle).toBe("Add eggs per year");
    expect(groupRowView(f({})).subtitle).toBe("Add eggs per year");
  });

  it("count label", () => {
    expect(groupRowView(f({ countText: "1" })).countLabel).toBe("1 hen");
    expect(groupRowView(f({ countText: "12" })).countLabel).toBe("12 hens");
    expect(groupRowView(f({ countText: "abc" })).countLabel).toBe("0 hens");
  });

  it("count is the number shown between the steppers, 0 when invalid", () => {
    expect(groupRowView(f({ countText: "12" })).count).toBe(12);
    expect(groupRowView(f({ countText: "abc" })).count).toBe(0);
  });
});

describe("stepGroupCount", () => {
  const c = (countText: string) => ({ ...blankGroupForm("k"), countText });
  it("steps and clamps to 1-999", () => {
    expect(stepGroupCount(c(""), 1)).toBe("1");
    expect(stepGroupCount(c("1"), -1)).toBe("1");
    expect(stepGroupCount(c("999"), 1)).toBe("999");
    expect(stepGroupCount(c("abc"), 1)).toBe("1");
    expect(stepGroupCount(c("5"), 1)).toBe("6");
    expect(stepGroupCount(c("5"), -1)).toBe("4");
  });
});
