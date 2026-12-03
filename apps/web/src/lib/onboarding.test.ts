import { describe, expect, test } from "bun:test";
import {
  PRIMARY_GOAL_OPTIONS,
  SETUP_INTENT_OPTIONS,
  blankGroupForm,
  editGroupYear,
  flockStepSubmission,
  groupsSubmission,
} from "@flocknerd/shared";
import { breedGroupListSchema, firstFlockSchema, flockWelcomeSchema } from "./onboarding";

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
});
