import { describe, expect, it } from "bun:test";
import type { AppRouter } from "@flocknerd/api";
import { createTRPCClient } from "@trpc/client";

import { DEMO_FLOCK_ID } from "./fixtures";
import { demoLink } from "./link";

const client = () => createTRPCClient<AppRouter>({ links: [demoLink()] });

describe("demoLink", () => {
  it("answers a query from the fixtures", async () => {
    const flocks = await client().flocks.getFlocks.query();
    expect(flocks.map((f) => f.id)).toEqual([DEMO_FLOCK_ID]);
  });

  it("rejects a query path with no fixture, naming it", async () => {
    const untyped = client() as unknown as { x: { y: { query: () => Promise<unknown> } } };
    await expect(untyped.x.y.query()).rejects.toThrow("Demo mode has no fixture for x.y");
  });

  it("resolves a mutation with a value shaped like the real one", async () => {
    const saved = await client().logs.updateLog.mutate({
      id: "log-1",
      date: "2026-12-15",
      count: 3,
      breedId: null,
      notes: "",
    });
    expect(saved).toMatchObject({ id: "log-1", date: "2026-12-15", count: 3, flockId: DEMO_FLOCK_ID });
    await expect(
      client().logs.createLog.mutate({ flockId: DEMO_FLOCK_ID, date: "2026-12-15", count: 2 }),
    ).resolves.toBeDefined();
  });
});
