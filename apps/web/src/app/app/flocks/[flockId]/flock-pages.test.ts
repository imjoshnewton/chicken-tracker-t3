import { beforeEach, describe, expect, mock, test } from "bun:test";

// Flock, Summary and Edit pages: only the flock's owner gets the page.
let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const owners: Record<string, string> = { f1: "u1", f2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
mock.module("../../../../services/ownership.service", () => ({
  ownsFlock: async (flockId: string, userId: string) => owners[flockId] === userId,
}));
// Any stats read from a page is a failure: the Summary screen reads on the client.
const statsRead = mock(() => {
  throw new Error("no stats read on the server");
});
mock.module("../../../../services/stats.service", () => ({
  getFlockSummary: statsRead,
  getMonthSummary: statsRead,
}));
const SummaryScreen = () => null;
mock.module("../../../../components/homestead/summary/SummaryScreen", () => ({ SummaryScreen }));
const findFirst = mock(async () => ({ id: "f1", breeds: [] }));
mock.module("@lib/db", () => ({ db: { query: { flock: { findFirst } } } }));
mock.module("../../../../components/shared/Card", () => ({ default: () => null }));
mock.module("../FlockEditForm", () => ({ default: () => null }));
const FlockScreen = () => null;
mock.module("../../../../components/homestead/flock/FlockScreen", () => ({ FlockScreen }));

const Summary = (await import("./summary/page")).default;
const Edit = (await import("./edit/page")).default;
const FlockPage = (await import("./page")).default;

const props = (flockId: string) => ({
  params: Promise.resolve({ flockId }),
  searchParams: Promise.resolve({ month: "11", year: "2026" }),
});

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
  statsRead.mockClear();
  findFirst.mockClear();
});

describe("flock summary page", () => {
  test("another user's flock goes to Today, like the Flock page", async () => {
    await expect(Summary(props("f2"))).rejects.toThrow("NEXT_REDIRECT:/app");
  });

  test("a missing (or just deleted) flock goes to Today, the same as another user's", async () => {
    await expect(Summary(props("nope"))).rejects.toThrow("NEXT_REDIRECT:/app");
  });

  test("the owner gets the Summary screen keyed by flock, with the raw month and year, and no stats read", async () => {
    const el = (await Summary(props("f1"))) as { type: unknown; key: unknown; props: unknown };
    expect(el.type).toBe(SummaryScreen);
    expect(el.key).toBe("f1");
    expect(el.props).toEqual({ flockId: "f1", month: "11", year: "2026" });
    expect(statsRead).not.toHaveBeenCalled();
  });

  test("missing or repeated month and year are passed as undefined", async () => {
    const el = (await Summary({
      params: Promise.resolve({ flockId: "f1" }),
      searchParams: Promise.resolve({ month: ["11", "12"] }),
    })) as { props: unknown };
    expect(el.props).toEqual({ flockId: "f1", month: undefined, year: undefined });
  });

  test("signed out is notFound", async () => {
    sessionUser = null;
    await expect(Summary(props("f1"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("flock edit page", () => {
  test("another user's flock is notFound and not loaded", async () => {
    await expect(Edit(props("f2"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(findFirst).not.toHaveBeenCalled();
  });

  test("the owner's flock loads", async () => {
    await Edit(props("f1"));
    expect(findFirst).toHaveBeenCalledTimes(1);
  });
});

describe("flock page", () => {
  test("another user's flock goes to Today", async () => {
    await expect(FlockPage(props("f2"))).rejects.toThrow("NEXT_REDIRECT:/app");
  });

  test("a missing (or just deleted) flock goes to Today, the same as another user's", async () => {
    await expect(FlockPage(props("nope"))).rejects.toThrow("NEXT_REDIRECT:/app");
  });

  test("the owner gets the Flock screen for that flock and user", async () => {
    const el = (await FlockPage(props("f1"))) as { type: unknown; props: unknown };
    expect(el.type).toBe(FlockScreen);
    expect(el.props).toEqual({ flockId: "f1", userId: "u1" });
  });

  test("signed out is notFound", async () => {
    sessionUser = null;
    await expect(FlockPage(props("f1"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("a Clerk-only user (no database row)", () => {
  test("gets notFound on every page", async () => {
    sessionUser = { id: "u1" };
    await expect(Summary(props("f1"))).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(Edit(props("f1"))).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(FlockPage(props("f1"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
