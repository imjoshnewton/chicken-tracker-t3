import { beforeEach, describe, expect, mock, test } from "bun:test";

// The finisher is driven only through its injected deps; the real modules are stubbed so nothing connects.
const ROOT_DB = { root: true };
mock.module("@lib/db", () => ({ db: ROOT_DB, sql: {} }));
mock.module("@lib/firebase-admin", () => ({ photoStore: async () => null }));
mock.module("./account.service", () => ({
  finishDeletion: async () => "done",
  markerPath: (userId: string) => `account-deletions/${userId}.json`,
  MARKER_PREFIX: "account-deletions/",
}));

const { runAccountFinisher } = await import("./account-finisher");

const NOW = new Date("2026-12-03T12:00:00.000Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

type Marker = { userId: string; prefixes: string[]; deletedAt: string | null; lastSweptAt: string | null };

let objects: Map<string, unknown>;
let deletedPrefixes: string[];
let failingPrefixes: Set<string>;
let deletedObjects: string[];
let logs: Array<{ event: string; detail: unknown }>;
let users: Set<string>;

const path = (userId: string) => `account-deletions/${userId}.json`;
const marker = (userId: string, fields: Partial<Marker>): Marker => ({
  userId,
  prefixes: [`uploads/${userId}/`, `uploads/clerk_${userId}/`],
  deletedAt: null,
  lastSweptAt: null,
  ...fields,
});
const put = (m: Marker) => objects.set(path(m.userId), m);
const get = (userId: string) => objects.get(path(userId)) as Marker | undefined;

const store = {
  bucket: "b",
  stat: async () => null,
  setDownloadToken: async (_path: string, token: string) => token,
  deletePrefix: async (prefix: string) => {
    if (failingPrefixes.has(prefix)) throw new Error("storage unavailable");
    deletedPrefixes.push(prefix);
  },
  writeJson: async (p: string, value: unknown) => {
    objects.set(p, structuredClone(value));
  },
  listJson: async (prefix: string) =>
    [...objects.entries()]
      .filter(([p]) => p.startsWith(prefix))
      .map(([p, value]) => ({ path: p, value: structuredClone(value), updated: NOW.toISOString() })),
  deleteObject: async (p: string) => {
    deletedObjects.push(p);
    objects.delete(p);
  },
};

function deps(over: Record<string, unknown> = {}) {
  return {
    db: ROOT_DB as never,
    findStaleTombstones: mock(async (_db: unknown, _cutoff: string, _limit: number) => [] as string[]),
    finishDeletion: mock(async (_userId: string) => "done" as const),
    readUser: mock(async (userId: string) => (users.has(userId) ? { id: userId } : undefined)),
    photoStore: async () => store,
    now: () => NOW,
    log: (event: string, detail?: unknown) => logs.push({ event, detail }),
    ...over,
  };
}

beforeEach(() => {
  objects = new Map();
  deletedPrefixes = [];
  failingPrefixes = new Set();
  deletedObjects = [];
  logs = [];
  users = new Set();
});

describe("runAccountFinisher: stale tombstones", () => {
  test("asks for up to 20 tombstones older than 15 minutes, from the given db", async () => {
    const d = deps();
    await runAccountFinisher(d);
    expect(d.findStaleTombstones).toHaveBeenCalledTimes(1);
    expect(d.findStaleTombstones.mock.calls[0]).toEqual([ROOT_DB, ago(15 * MIN), 20]);
  });

  test("one failing account doesn't stop the next; the failure is logged", async () => {
    const d = deps({
      findStaleTombstones: mock(async () => ["u1", "u2"]),
      finishDeletion: mock(async (userId: string) => {
        if (userId === "u1") throw new Error("Clerk 500");
        return "done" as const;
      }),
    });
    const result = await runAccountFinisher(d);
    expect(d.finishDeletion.mock.calls.map((c) => c)).toEqual([["u1"], ["u2"]]);
    expect(result).toMatchObject({ finished: 1, failed: 1 });
    expect(logs.find((l) => l.event === "account_finish_failed")?.detail).toMatchObject({ userId: "u1" });
  });

  test("a deletion that only got as far as scheduled counts as failed (the next run retries)", async () => {
    const d = deps({
      findStaleTombstones: mock(async () => ["u1"]),
      finishDeletion: mock(async () => "scheduled" as const),
    });
    expect(await runAccountFinisher(d)).toMatchObject({ finished: 0, failed: 1 });
  });

  test("logs carry only the error's name and message, never the error object", async () => {
    const secretful = Object.assign(new Error("boom"), { headers: { authorization: "Bearer sk_live_x" } });
    const d = deps({
      findStaleTombstones: mock(async () => ["u1"]),
      finishDeletion: mock(async () => {
        throw secretful;
      }),
    });
    await runAccountFinisher(d);
    expect(JSON.stringify(logs)).not.toContain("sk_live_x");
    expect(logs[0]?.detail).toEqual({ userId: "u1", error: "Error: boom" });
  });

  test("a failing tombstone lookup is logged and the sweeps still run", async () => {
    put(marker("u1", { deletedAt: ago(16 * MIN) }));
    const d = deps({
      findStaleTombstones: mock(async () => {
        throw new Error("db down");
      }),
    });
    const result = await runAccountFinisher(d);
    expect(logs.map((l) => l.event)).toContain("account_finisher_lookup_failed");
    expect(result.swept).toBe(1);
  });

  test("stops starting new work once the run's time budget is spent", async () => {
    let clock = NOW.getTime();
    put(marker("m1", { deletedAt: ago(16 * MIN) }));
    const d = deps({
      now: () => new Date(clock),
      findStaleTombstones: mock(async () => ["u1", "u2", "u3"]),
      finishDeletion: mock(async () => {
        clock += 20_000;
        return "done" as const;
      }),
    });
    const result = await runAccountFinisher(d);
    expect(d.finishDeletion).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ finished: 2, failed: 0, swept: 0 });
    expect(deletedPrefixes).toEqual([]);
    expect(logs.map((l) => l.event)).toContain("account_finisher_budget_spent");
  });
});

describe("runAccountFinisher: photo re-sweeps", () => {
  test("deleted 16 minutes ago and never swept: swept, lastSweptAt set, marker kept", async () => {
    put(marker("u1", { deletedAt: ago(16 * MIN) }));
    const result = await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual(["uploads/u1/", "uploads/clerk_u1/"]);
    expect(get("u1")?.lastSweptAt).toBe(NOW.toISOString());
    expect(get("u1")?.deletedAt).toBe(ago(16 * MIN));
    expect(deletedObjects).toEqual([]);
    expect(result.swept).toBe(1);
  });

  test("a marker naming flocks' summary images: the re-sweep removes those prefixes too", async () => {
    put(marker("u1", { deletedAt: ago(16 * MIN), prefixes: ["uploads/u1/", "summary-images/f1", "summary-images/f2"] }));
    const result = await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual(["uploads/u1/", "summary-images/f1", "summary-images/f2"]);
    expect(get("u1")?.lastSweptAt).toBe(NOW.toISOString());
    expect(result.swept).toBe(1);
  });

  test("deleted 10 minutes ago and never swept: not yet", async () => {
    put(marker("u1", { deletedAt: ago(10 * MIN) }));
    await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual([]);
    expect(get("u1")?.lastSweptAt).toBeNull();
  });

  test("swept 25 hours ago, deleted 3 days ago: swept again, marker kept", async () => {
    put(marker("u1", { deletedAt: ago(3 * DAY), lastSweptAt: ago(25 * HOUR) }));
    await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual(["uploads/u1/", "uploads/clerk_u1/"]);
    expect(get("u1")?.lastSweptAt).toBe(NOW.toISOString());
    expect(deletedObjects).toEqual([]);
  });

  test("swept 25 hours ago, deleted 8 days ago: swept, then the marker is deleted", async () => {
    put(marker("u1", { deletedAt: ago(8 * DAY), lastSweptAt: ago(25 * HOUR) }));
    const result = await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual(["uploads/u1/", "uploads/clerk_u1/"]);
    expect(deletedObjects).toEqual([path("u1")]);
    expect(get("u1")).toBeUndefined();
    expect(result.swept).toBe(1);
  });

  test("swept 1 hour ago: untouched", async () => {
    const m = marker("u1", { deletedAt: ago(9 * DAY), lastSweptAt: ago(1 * HOUR) });
    put(m);
    await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual([]);
    expect(deletedObjects).toEqual([]);
    expect(get("u1")).toEqual(m);
  });

  test("a sweep failure at 8 days keeps the marker (and its lastSweptAt) for the next run", async () => {
    put(marker("u1", { deletedAt: ago(8 * DAY), lastSweptAt: ago(25 * HOUR) }));
    failingPrefixes.add("uploads/u1/");
    const result = await runAccountFinisher(deps());
    expect(deletedPrefixes).toEqual(["uploads/clerk_u1/"]);
    expect(deletedObjects).toEqual([]);
    expect(get("u1")?.lastSweptAt).toBe(ago(25 * HOUR));
    expect(result.swept).toBe(0);
    expect(logs.find((l) => l.event === "photo_sweep_failed")?.detail).toEqual({
      userId: "u1",
      prefix: "uploads/u1/",
      error: "Error: storage unavailable",
    });
  });

  test("a failed sweep of one marker doesn't stop the next", async () => {
    put(marker("u1", { deletedAt: ago(2 * DAY), lastSweptAt: ago(25 * HOUR) }));
    put(marker("u2", { deletedAt: ago(2 * DAY), lastSweptAt: ago(25 * HOUR) }));
    failingPrefixes.add("uploads/u1/");
    const result = await runAccountFinisher(deps());
    expect(deletedPrefixes).toContain("uploads/u2/");
    expect(get("u2")?.lastSweptAt).toBe(NOW.toISOString());
    expect(result.swept).toBe(1);
  });

  test("deletedAt null and the user row gone (crash right after the commit): deletedAt set, then handled", async () => {
    put(marker("u1", {}));
    await runAccountFinisher(deps());
    expect(get("u1")?.deletedAt).toBe(NOW.toISOString());
    expect(get("u1")?.lastSweptAt).toBeNull();
    expect(deletedPrefixes).toEqual([]);

    // 16 minutes later the first re-sweep runs.
    const later = new Date(NOW.getTime() + 16 * MIN);
    const result = await runAccountFinisher(deps({ now: () => later }));
    expect(deletedPrefixes).toEqual(["uploads/u1/", "uploads/clerk_u1/"]);
    expect(get("u1")?.lastSweptAt).toBe(later.toISOString());
    expect(result.swept).toBe(1);
  });

  test("deletedAt null and the user row still there: untouched (the tombstone pass owns it)", async () => {
    users.add("u1");
    const m = marker("u1", {});
    put(m);
    const d = deps();
    await runAccountFinisher(d);
    expect(d.readUser).toHaveBeenCalledWith("u1");
    expect(get("u1")).toEqual(m);
    expect(deletedPrefixes).toEqual([]);
  });

  test("an object that isn't a marker is skipped and never deleted", async () => {
    objects.set("account-deletions/junk.json", { hello: 1 });
    await runAccountFinisher(deps());
    expect(deletedObjects).toEqual([]);
    expect(objects.has("account-deletions/junk.json")).toBe(true);
  });

  test("sweeps at most 20 markers per run, the longest-waiting first", async () => {
    for (let i = 0; i < 25; i++) {
      put(marker(`u${i}`, { deletedAt: ago(3 * DAY), lastSweptAt: ago(25 * HOUR + i * MIN) }));
    }
    const result = await runAccountFinisher(deps());
    expect(result.swept).toBe(20);
    expect(get("u24")?.lastSweptAt).toBe(NOW.toISOString());
    expect(get("u0")?.lastSweptAt).toBe(ago(25 * HOUR));
  });

  test("a failing marker listing is logged; the tombstone counts still come back", async () => {
    const d = deps({
      findStaleTombstones: mock(async () => ["u1"]),
      photoStore: async () => ({
        ...store,
        listJson: async () => {
          throw new Error("bucket 503");
        },
      }),
    });
    expect(await runAccountFinisher(d)).toEqual({ finished: 1, failed: 0, swept: 0 });
    expect(logs.map((l) => l.event)).toContain("photo_sweep_failed");
  });

  test("no photo store: the sweeps are skipped with a log", async () => {
    const d = deps({ findStaleTombstones: mock(async () => ["u1"]), photoStore: async () => null });
    expect(await runAccountFinisher(d)).toEqual({ finished: 1, failed: 0, swept: 0 });
    expect(logs.map((l) => l.event)).toContain("photo_sweep_skipped");
  });
});
