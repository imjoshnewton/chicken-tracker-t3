import { describe, expect, test } from "bun:test";
import {
  ONBOARDING_DESCRIPTION_MAX,
  ONBOARDING_MAX_GROUPS,
  ONBOARDING_NAME_MAX,
  ONBOARDING_TYPE_MAX,
  PRIMARY_GOAL_OPTIONS,
  SETUP_INTENT_OPTIONS,
  blankGroupForm,
  editGroupYear,
  flockStepSubmission,
  groupsSubmission,
  needsOnboarding,
} from "@flocknerd/shared";
import {
  appEntryRedirect,
  breedGroupListSchema,
  firstEggLogSchema,
  firstFlockSchema,
  flockWelcomeSchema,
  isOnboardingPath,
} from "./onboarding";

describe("shared onboarding output fits the server's zod schemas", () => {
  test("Welcome's choices are exactly the schema's enums", () => {
    expect([...flockWelcomeSchema.shape.setupIntent.options]).toEqual(SETUP_INTENT_OPTIONS.map((o) => o.value));
    expect([...flockWelcomeSchema.shape.primaryGoal.options]).toEqual(PRIMARY_GOAL_OPTIONS.map((o) => o.value));
  });

  test("the first-flock submission parses", () => {
    const result = flockStepSubmission({ name: " A ", description: "", type: "quail" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(firstFlockSchema.parse(result.input)).toEqual({ name: "A", description: "", type: "quail" });
  });

  test("the flock limits match the schema at their boundaries", () => {
    expect([ONBOARDING_NAME_MAX, ONBOARDING_DESCRIPTION_MAX, ONBOARDING_TYPE_MAX]).toEqual([120, 500, 80]);
    const atLimit = flockStepSubmission({
      name: "a".repeat(ONBOARDING_NAME_MAX),
      description: "d".repeat(ONBOARDING_DESCRIPTION_MAX),
      type: "t".repeat(ONBOARDING_TYPE_MAX),
    });
    expect(atLimit.ok).toBe(true);
    if (!atLimit.ok) return;
    expect(firstFlockSchema.safeParse(atLimit.input).success).toBe(true);

    const longName = { name: "a".repeat(ONBOARDING_NAME_MAX + 1), description: "", type: "chickens" };
    expect(flockStepSubmission(longName)).toEqual({ ok: false, error: "long" });
    expect(firstFlockSchema.safeParse(longName).success).toBe(false);

    const longType = { name: "A", description: "", type: "t".repeat(ONBOARDING_TYPE_MAX + 1) };
    expect(flockStepSubmission(longType)).toEqual({ ok: false, error: "long" });
    expect(firstFlockSchema.safeParse(longType).success).toBe(false);
  });

  test("a new breed group with a range rate parses", () => {
    const form = editGroupYear({ ...blankGroupForm("g1"), breed: "Barred Rock", countText: "4" }, "250–300");
    const result = groupsSubmission([form]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parsed = breedGroupListSchema.parse({ groups: result.groups });
    expect(parsed.groups).toHaveLength(1);
    expect(parsed.groups[0]?.name).toBe("Barred Rock");
    expect(parsed.groups[0]?.count).toBe(4);
    expect(parsed.groups[0]?.averageProduction).toBeCloseTo(275 / 365, 6);
  });

  test("the breed-group and first-log limits match the schemas at their boundaries", () => {
    const g = { name: "n", breed: "b", description: "", count: 1, averageProduction: 0 };
    const groups = (n: number, over: Partial<typeof g> = {}) => ({ groups: Array.from({ length: n }, () => ({ ...g, ...over })) });
    expect(breedGroupListSchema.safeParse(groups(ONBOARDING_MAX_GROUPS)).success).toBe(true);
    expect(breedGroupListSchema.safeParse(groups(ONBOARDING_MAX_GROUPS + 1)).success).toBe(false);
    for (const key of ["name", "breed"] as const) {
      expect(breedGroupListSchema.safeParse(groups(1, { [key]: "x".repeat(ONBOARDING_NAME_MAX) })).success).toBe(true);
      expect(breedGroupListSchema.safeParse(groups(1, { [key]: "x".repeat(ONBOARDING_NAME_MAX + 1) })).success).toBe(false);
    }
    const desc = (n: number) => groups(1, { description: "d".repeat(n) });
    expect(breedGroupListSchema.safeParse(desc(ONBOARDING_DESCRIPTION_MAX)).success).toBe(true);
    expect(breedGroupListSchema.safeParse(desc(ONBOARDING_DESCRIPTION_MAX + 1)).success).toBe(false);
    const log = (notes: string) => ({ skipped: false, date: "2026-12-01", count: 3, notes });
    expect(firstEggLogSchema.safeParse(log("n".repeat(ONBOARDING_DESCRIPTION_MAX))).success).toBe(true);
    expect(firstEggLogSchema.safeParse(log("n".repeat(ONBOARDING_DESCRIPTION_MAX + 1))).success).toBe(false);
  });
});

describe("isOnboardingPath", () => {
  test.each(["/app/onboarding", "/app/onboarding/", "/app/onboarding/x"])("%s -> true", (path) => {
    expect(isOnboardingPath(path)).toBe(true);
  });
  test.each(["/app/onboardingx", "/app", "/app/", "/app/flocks", "/onboarding", ""])("%p -> false", (path) => {
    expect(isOnboardingPath(path)).toBe(false);
  });
});

describe("appEntryRedirect", () => {
  test("needs onboarding, off the route: into onboarding", () => {
    expect(appEntryRedirect({ needsOnboarding: true, onOnboardingRoute: false })).toBe("/app/onboarding");
  });
  test("doesn't need it, on the route: to Today", () => {
    expect(appEntryRedirect({ needsOnboarding: false, onOnboardingRoute: true })).toBe("/app");
  });
  test("already where it belongs: no redirect", () => {
    expect(appEntryRedirect({ needsOnboarding: true, onOnboardingRoute: true })).toBeNull();
    expect(appEntryRedirect({ needsOnboarding: false, onOnboardingRoute: false })).toBeNull();
  });
  test("an established user (no onboarding timestamps, 2 flocks) is never sent in", () => {
    const established = { onboardingStartedAt: null, onboardingCompletedAt: null };
    const needs = needsOnboarding(established, { activeFlockIds: ["a", "b"], onboardingFlockId: null });
    expect(appEntryRedirect({ needsOnboarding: needs, onOnboardingRoute: isOnboardingPath("/app/onboarding") })).toBe(
      "/app",
    );
    expect(appEntryRedirect({ needsOnboarding: needs, onOnboardingRoute: isOnboardingPath("/app") })).toBeNull();
  });
});
