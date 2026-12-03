import { beforeEach, describe, expect, mock, test } from "bun:test";

let saved: { context: Record<string, unknown>; defaultFlock: string | null };
const owned = new Set(["mine"]);

mock.module("@lib/auth", () => ({ currentUsr: async () => ({ id: "u1", clerkId: "clerk_u1" }) }));
const findOwnedFlockId = mock(async (_userId: string, ...ids: Array<string | null | undefined>) => {
  return ids.find((id) => id && owned.has(id)) ?? null;
});
mock.module("../../../services/onboarding.service", () => ({
  getOnboardingState: async () => ({
    onboardingCurrentStep: 3,
    onboardingContext: saved.context,
    defaultFlock: saved.defaultFlock,
  }),
  findOwnedFlockId,
}));
const getFlockById = mock(async (id: string) => ({ id, breeds: [] }));
mock.module("../../../services/flocks.service", () => ({ getFlockById }));
mock.module("../../../components/homestead/onboarding/OnboardingScreen", () => ({ OnboardingScreen: () => null }));

const OnboardingPage = (await import("./page")).default;

const renderProps = async (searchParams: Record<string, string> = {}) => {
  const element = (await OnboardingPage({ searchParams: Promise.resolve(searchParams) })) as {
    props: { summaryFlock: unknown; currentStep: number; unlockedStep: number };
  };
  return element.props;
};
const render = async () => (await renderProps()).summaryFlock;

beforeEach(() => {
  getFlockById.mockClear();
  findOwnedFlockId.mockClear();
});

describe("onboarding page summary flock", () => {
  test("a foreign saved/default flock is not loaded", async () => {
    saved = { context: { flock: { flockId: "theirs" } }, defaultFlock: "theirs" };
    expect(await render()).toBeNull();
    expect(getFlockById).not.toHaveBeenCalled();
    expect(findOwnedFlockId.mock.calls[0]).toEqual(["u1", "theirs", "theirs"]);
  });

  test("the user's own saved flock is loaded", async () => {
    saved = { context: { flock: { flockId: "mine" } }, defaultFlock: null };
    expect(await render()).toEqual({ id: "mine", breeds: [] });
  });

  test("falls back to an owned default flock", async () => {
    saved = { context: { flock: { flockId: "theirs" } }, defaultFlock: "mine" };
    expect(await render()).toEqual({ id: "mine", breeds: [] });
  });
});

describe("onboarding page step", () => {
  test("a step past the unlocked one resumes at the unlocked step", async () => {
    saved = { context: {}, defaultFlock: null };
    const props = await renderProps({ step: "5" });
    expect(props.currentStep).toBe(3);
    expect(props.unlockedStep).toBe(3);
  });

  test("a fractional step truncates to a whole step", async () => {
    saved = { context: {}, defaultFlock: null };
    expect((await renderProps({ step: "2.5" })).currentStep).toBe(2);
  });

  test("a step that isn't a number resumes at the unlocked step", async () => {
    saved = { context: {}, defaultFlock: null };
    expect((await renderProps({ step: "abc" })).currentStep).toBe(3);
    expect((await renderProps({ step: "Infinity" })).currentStep).toBe(3);
  });
});
