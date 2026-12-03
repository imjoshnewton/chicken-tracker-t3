import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = { id: string; deleted: boolean | null };

let user: { id: string; onboardingStartedAt: Date | null; onboardingCompletedAt: Date | null };
let pathname: string;
let rows: Row[];

mock.module("@lib/auth", () => ({ currentUsr: async () => user }));
mock.module("next/headers", () => ({
  headers: async () => ({ get: (name: string) => (name === "x-pathname" ? pathname : null) }),
  cookies: async () => ({ get: () => undefined }),
}));
mock.module("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
mock.module("@clerk/nextjs/server", () => ({ auth: async () => ({}) }));
const getUserNotifications = mock(async () => []);
mock.module("../_trpc/serverClient", () => ({
  getServerClient: () => ({ auth: { getUserNotifications } }),
}));
mock.module("./AppLayout", () => ({ default: () => null }));
mock.module("./Provider", () => ({ TrpcProvider: () => null }));

// The real flocks service, over a mocked repository: the guard's count is the service's own.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
}));
const getFlockStatesByUserId = mock(async (_db: unknown, _userId: string) => rows);
const getFlocksByUserId = mock(async (_db: unknown, _userId: string) =>
  rows.map((r) => ({ id: r.id, name: r.id, description: null, imageUrl: null, type: null, userId: "u1" })),
);
mock.module("../../data/flocks.repository", () => ({ getFlockStatesByUserId, getFlocksByUserId }));

const RootLayout = (await import("./layout")).default;

const ACTIVE: Row[] = [{ id: "a", deleted: false }];
const DELETED: Row[] = [{ id: "d", deleted: true }];
const MIXED: Row[] = [
  { id: "d", deleted: true },
  { id: "a", deleted: false },
];

/** Runs the layout: the redirect it throws (`REDIRECT:<to>`), or the AppLayout props it renders. */
async function enter(path: string) {
  pathname = path;
  try {
    const element = (await RootLayout({ children: null })) as {
      props: { children: { props: { onboardingActive: boolean; flocks: unknown[] } } };
    };
    return { redirect: null, appLayout: element.props.children.props };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (!message.startsWith("REDIRECT:")) throw e;
    return { redirect: message.slice("REDIRECT:".length), appLayout: null };
  }
}

beforeEach(() => {
  user = { id: "u1", onboardingStartedAt: null, onboardingCompletedAt: null };
  rows = [];
  getFlockStatesByUserId.mockClear();
  getFlocksByUserId.mockClear();
  getUserNotifications.mockClear();
});

describe("app layout onboarding guard", () => {
  test("deleted-only flocks on /app: into onboarding", async () => {
    rows = DELETED;
    expect((await enter("/app")).redirect).toBe("/app/onboarding");
    expect(getFlockStatesByUserId.mock.calls[0]?.[1]).toBe("u1");
  });

  test("an established user (active flock, no timestamps) stays on /app", async () => {
    rows = ACTIVE;
    const result = await enter("/app");
    expect(result.redirect).toBeNull();
    expect(result.appLayout?.onboardingActive).toBe(false);
    expect(result.appLayout?.flocks).toHaveLength(1);
  });

  test("an established user opening /app/onboarding goes to /app", async () => {
    rows = ACTIVE;
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
  });

  test("mixed active and deleted flocks stay on /app", async () => {
    rows = MIXED;
    expect((await enter("/app")).redirect).toBeNull();
  });

  test("an established user on a legacy page stays there", async () => {
    rows = ACTIVE;
    expect((await enter("/app/flocks")).redirect).toBeNull();
  });

  test("a started onboarding with deleted-only flocks renders onboarding", async () => {
    rows = DELETED;
    user.onboardingStartedAt = new Date("2026-12-01T00:00:00Z");
    const result = await enter("/app/onboarding");
    expect(result.redirect).toBeNull();
    expect(result.appLayout?.onboardingActive).toBe(true);
    expect(result.appLayout?.flocks).toEqual([]);
    expect(getUserNotifications).not.toHaveBeenCalled();
    expect(getFlocksByUserId).not.toHaveBeenCalled();
  });

  test("a started onboarding with an active flock (made in step 2) stays in onboarding", async () => {
    rows = ACTIVE;
    user.onboardingStartedAt = new Date("2026-12-01T00:00:00Z");
    expect((await enter("/app/onboarding")).redirect).toBeNull();
    expect((await enter("/app")).redirect).toBe("/app/onboarding");
  });

  test("a completed user with no flocks opening /app/onboarding goes to /app", async () => {
    user.onboardingCompletedAt = new Date("2026-12-02T00:00:00Z");
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
    expect((await enter("/app")).redirect).toBeNull();
  });

  test("a completed user's active flocks aren't counted", async () => {
    rows = ACTIVE;
    user.onboardingCompletedAt = new Date("2026-12-02T00:00:00Z");
    expect((await enter("/app")).redirect).toBeNull();
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
    expect(getFlockStatesByUserId).not.toHaveBeenCalled();
  });
});
