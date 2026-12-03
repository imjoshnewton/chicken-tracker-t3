import { beforeEach, describe, expect, mock, test } from "bun:test";

// Flock, Summary and Edit pages: only the flock's owner gets past notFound().
let sessionUser: { id?: string; clerkId?: string | null } | null = { id: "u1", clerkId: "clerk_u1" };
const owners: Record<string, string> = { f1: "u1", f2: "u2" };

mock.module("@lib/auth", () => ({ currentUsr: async () => sessionUser }));
mock.module("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
mock.module("../../../../services/ownership.service", () => ({
  ownsFlock: async (flockId: string, userId: string) => owners[flockId] === userId,
}));
const getFlockSummary = mock(async (input: Record<string, unknown>) => ({ ...input }));
mock.module("../../../../services/stats.service", () => ({ getFlockSummary }));
mock.module("./summary/FlockSummary", () => ({ default: () => null }));
const findFirst = mock(async () => ({ id: "f1", breeds: [] }));
mock.module("@lib/db", () => ({ db: { query: { flock: { findFirst } } } }));
mock.module("../../../../components/shared/Card", () => ({ default: () => null }));
mock.module("../FlockEditForm", () => ({ default: () => null }));
const FlockScreen = () => null;
mock.module("../../../../components/homestead/flock/FlockScreen", () => ({ FlockScreen }));
// Flocks the user deleted (ownsFlock is false for them).
const deleted: Record<string, string> = { gone: "u1" };
mock.module("../../../../services/flocks.service", () => ({
  getFlockBasic: async (flockId: string) =>
    deleted[flockId] ? { id: flockId, userId: deleted[flockId], deleted: true } : undefined,
}));

const Summary = (await import("./summary/page")).default;
const Edit = (await import("./edit/page")).default;
const FlockPage = (await import("./page")).default;

const props = (flockId: string) => ({
  params: Promise.resolve({ flockId }),
  searchParams: Promise.resolve({ month: "11", year: "2026" }),
});

beforeEach(() => {
  sessionUser = { id: "u1", clerkId: "clerk_u1" };
  getFlockSummary.mockClear();
  findFirst.mockClear();
});

describe("flock summary page", () => {
  test("another user's flock is notFound and nothing is read", async () => {
    await expect(Summary(props("f2"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getFlockSummary).not.toHaveBeenCalled();
  });

  test("the owner's summary is read for the session user", async () => {
    await Summary(props("f1"));
    expect(getFlockSummary.mock.calls[0]?.[0]).toMatchObject({ userId: "u1", flockId: "f1" });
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
  test("another user's flock is notFound", async () => {
    await expect(FlockPage(props("f2"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  test("a missing flock is notFound", async () => {
    await expect(FlockPage(props("nope"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  test("the owner gets the Flock screen for that flock and user", async () => {
    const el = (await FlockPage(props("f1"))) as { type: unknown; props: unknown };
    expect(el.type).toBe(FlockScreen);
    expect(el.props).toEqual({ flockId: "f1", userId: "u1" });
  });

  test("the owner's just-deleted flock goes to Today, not a 404", async () => {
    await expect(FlockPage(props("gone"))).rejects.toThrow("NEXT_REDIRECT");
  });

  test("someone else's deleted flock is notFound", async () => {
    sessionUser = { id: "u2", clerkId: "clerk_u2" };
    await expect(FlockPage(props("gone"))).rejects.toThrow("NEXT_NOT_FOUND");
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
