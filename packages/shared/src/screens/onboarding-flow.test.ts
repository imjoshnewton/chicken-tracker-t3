import { describe, expect, test } from "bun:test";
import {
  ONBOARDING_EGG_LOG_MESSAGES,
  ONBOARDING_FLOCK_MESSAGES,
  ONBOARDING_GROUP_MESSAGES,
  ONBOARDING_NO_FLOCK_MESSAGE,
  STEP_SAVE_FAILED,
  STEP_TRANSITION_FAILED,
  summaryFlockView,
} from "./onboarding-flow";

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
