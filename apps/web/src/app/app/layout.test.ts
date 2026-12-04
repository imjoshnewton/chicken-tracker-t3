import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = { id: string; name: string; deleted: boolean | null };

let cookieFlockId: string | undefined;
let user: {
  id: string;
  defaultFlock?: string | null;
  onboardingStartedAt: Date | null;
  onboardingCompletedAt: Date | null;
  onboardingContext: unknown;
};
let pathname: string;
let rows: Row[];

mock.module("@lib/auth", () => ({ currentUsr: async () => user }));
mock.module("next/headers", () => ({
  headers: async () => ({ get: (name: string) => (name === "x-pathname" ? pathname : null) }),
  cookies: async () => ({
    get: (name: string) => (name === "fn-flock" && cookieFlockId ? { value: cookieFlockId } : undefined),
  }),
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

// The real flocks service, over a mocked repository: the guard's active ids are the service's own.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("@lib/db/utils", () => ({
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
  // The service's writes import the user lock, which needs it; the layout only reads.
  runTransaction: async () => {
    throw new Error("the layout writes nothing");
  },
}));
const getFlockStatesByUserId = mock(async (_db: unknown, _userId: string) => rows);
// The layout reads flocks once; the legacy list read must not run alongside it.
const getFlocksByUserId = mock(async (_db: unknown, _userId: string) => {
  throw new Error("the layout reads flocks once, through getFlockStatesByUserId");
});
mock.module("../../data/flocks.repository", () => ({ getFlockStatesByUserId, getFlocksByUserId }));

const RootLayout = (await import("./layout")).default;
const { resolveShellFlockId } = await import("../../lib/shell/current-flock");

const row = (id: string, deleted: boolean | null = false): Row => ({ id, name: `Flock ${id}`, deleted });
const ACTIVE: Row[] = [row("a")];
const DELETED: Row[] = [row("d", true)];
const MIXED: Row[] = [row("d", true), row("a")];
const STARTED = new Date("2026-12-01T00:00:00Z");
/** A started onboarding whose step 2 made flock `own`. */
const startedWith = (flockId?: string) => {
  user.onboardingStartedAt = STARTED;
  user.onboardingContext = flockId ? { flock: { flockId, name: "Mine" } } : {};
};

/** Runs the layout: the redirect it throws (`REDIRECT:<to>`), or the AppLayout props it renders. */
async function enter(path: string) {
  pathname = path;
  try {
    const element = (await RootLayout({ children: null })) as {
      props: {
        children: {
          props: {
            onboardingActive: boolean;
            flocks: { id: string; name: string }[];
            defaultFlockId: string | null;
            initialCookieFlockId: string | null;
          };
        };
      };
    };
    return { redirect: null, appLayout: element.props.children.props };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (!message.startsWith("REDIRECT:")) throw e;
    return { redirect: message.slice("REDIRECT:".length), appLayout: null };
  }
}

beforeEach(() => {
  user = { id: "u1", onboardingStartedAt: null, onboardingCompletedAt: null, onboardingContext: null };
  rows = [];
  cookieFlockId = undefined;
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
    expect(result.appLayout?.flocks).toEqual([{ id: "a", name: "Flock a" }]);
    expect(getFlockStatesByUserId).toHaveBeenCalledTimes(1);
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
    startedWith();
    const result = await enter("/app/onboarding");
    expect(result.redirect).toBeNull();
    expect(result.appLayout?.onboardingActive).toBe(true);
    expect(result.appLayout?.flocks).toEqual([]);
    expect(getUserNotifications).not.toHaveBeenCalled();
  });

  test("a started onboarding whose only active flock is its own (made in step 2) stays in onboarding", async () => {
    rows = [row("own")];
    startedWith("own");
    expect((await enter("/app/onboarding")).redirect).toBeNull();
    expect((await enter("/app")).redirect).toBe("/app/onboarding");
  });

  test("a started onboarding with its own flock and another active one is established: /app", async () => {
    rows = [row("own"), row("other")];
    startedWith("own");
    expect((await enter("/app")).redirect).toBeNull();
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
  });

  test("a started onboarding with active flocks and no flock in its context is established: /app", async () => {
    rows = [row("a"), row("b")];
    startedWith();
    expect((await enter("/app")).redirect).toBeNull();
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
  });

  test("a started onboarding with its own flock and only a deleted other one stays in onboarding", async () => {
    rows = [row("own"), row("other", true)];
    startedWith("own");
    expect((await enter("/app")).redirect).toBe("/app/onboarding");
    expect((await enter("/app/onboarding")).redirect).toBeNull();
  });

  test("a never-started established user stays on /app", async () => {
    rows = [row("a"), row("b")];
    user.onboardingContext = { flock: { flockId: "a" } };
    expect((await enter("/app")).redirect).toBeNull();
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
  });

  test("a completed user with no flocks opening /app/onboarding goes to /app", async () => {
    user.onboardingCompletedAt = new Date("2026-12-02T00:00:00Z");
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
    expect((await enter("/app")).redirect).toBeNull();
  });

  test("a completed user on /app/onboarding goes to /app without a flock read", async () => {
    rows = ACTIVE;
    user.onboardingCompletedAt = new Date("2026-12-02T00:00:00Z");
    startedWith("a");
    expect((await enter("/app/onboarding")).redirect).toBe("/app");
    expect(getFlockStatesByUserId).not.toHaveBeenCalled();
  });

  test("a completed user on /app reads flocks once, for the shell", async () => {
    rows = MIXED;
    user.onboardingCompletedAt = new Date("2026-12-02T00:00:00Z");
    const result = await enter("/app");
    expect(result.redirect).toBeNull();
    expect(result.appLayout?.flocks).toEqual([{ id: "a", name: "Flock a" }]);
    expect(getFlockStatesByUserId).toHaveBeenCalledTimes(1);
  });

  test("the shell never offers an archived flock and keeps a legacy null-deleted one", async () => {
    rows = [row("arch", true), row("legacy", null), row("live", false)];
    const result = await enter("/app");
    expect(result.redirect).toBeNull();
    expect(result.appLayout?.flocks).toEqual([
      { id: "legacy", name: "Flock legacy" },
      { id: "live", name: "Flock live" },
    ]);
  });

  test("archived-only onboarding, then a new flock: completion with a stale archived cookie lands on the new flock", async () => {
    // Before setup: only an archived flock, and the switcher cookie still names it.
    rows = [row("arch", true)];
    cookieFlockId = "arch";
    expect((await enter("/app")).redirect).toBe("/app/onboarding");

    // Step 2 made "new"; finishing set it as the default and completed onboarding.
    rows = [row("arch", true), row("new")];
    user.onboardingStartedAt = STARTED;
    user.onboardingContext = { flock: { flockId: "new" } };
    user.onboardingCompletedAt = new Date("2026-12-03T00:00:00Z");
    user.defaultFlock = "new";
    const result = await enter("/app");
    expect(result.redirect).toBeNull();
    const props = result.appLayout!;
    expect(props.flocks).toEqual([{ id: "new", name: "Flock new" }]);
    expect(props.initialCookieFlockId).toBe("arch");
    expect(
      resolveShellFlockId({
        flocks: props.flocks,
        pendingId: null,
        routeFlockId: null,
        selectedId: props.initialCookieFlockId,
        defaultFlockId: props.defaultFlockId,
      }),
    ).toBe("new");
  });
});
