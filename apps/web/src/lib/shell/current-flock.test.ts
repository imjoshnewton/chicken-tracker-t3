import { describe, expect, test } from "bun:test";
import {
  effectivePending,
  reconcileFlockSelection,
  resolveShellFlockId,
  shouldWriteFlockCookie,
  toShellFlocks,
  type PendingSwitch,
} from "./current-flock";
import { flockIdFromLocation, flockSwitchHref } from "./nav";
import { selectedFlockSnapshot } from "./selected-flock-store";

const flocks = [{ id: "a" }, { id: "b" }, { id: "c" }];

function resolve(input: {
  pendingId?: string | null;
  routeFlockId?: string | null;
  selectedId?: string | null;
  defaultFlockId?: string | null;
  flocks?: { id: string }[];
}) {
  return resolveShellFlockId({
    flocks: input.flocks ?? flocks,
    pendingId: input.pendingId ?? null,
    routeFlockId: input.routeFlockId ?? null,
    selectedId: input.selectedId ?? null,
    defaultFlockId: input.defaultFlockId ?? null,
  });
}

describe("resolveShellFlockId", () => {
  test("conflicting deep link: the route wins over cookie and default", () => {
    expect(resolve({ routeFlockId: "a", selectedId: "b", defaultFlockId: "c" })).toBe("a");
  });

  test("a foreign or deleted route id falls through to the cookie", () => {
    expect(resolve({ routeFlockId: "zz", selectedId: "b" })).toBe("b");
  });

  test("a stale cookie falls through to the default", () => {
    expect(resolve({ selectedId: "gone", defaultFlockId: "c" })).toBe("c");
  });

  test("an archived cookie id (absent from the shell list) gives way to the new default", () => {
    // The shell list leaves archived flocks out, so "old" is not offered.
    expect(resolve({ flocks: [{ id: "new" }], selectedId: "old", defaultFlockId: "new" })).toBe("new");
    expect(resolve({ flocks: [{ id: "b" }, { id: "new" }], selectedId: "old", defaultFlockId: "new" })).toBe("new");
  });

  test("nothing set: the first flock", () => {
    expect(resolve({})).toBe("a");
  });

  test("no flocks: null", () => {
    expect(resolve({ flocks: [], routeFlockId: "a", selectedId: "b", defaultFlockId: "c" })).toBeNull();
  });

  test("back/forward: each page shows its own flock with the same cookie", () => {
    expect(resolve({ routeFlockId: "a", selectedId: "b" })).toBe("a");
    expect(resolve({ routeFlockId: "b", selectedId: "b" })).toBe("b");
    expect(resolve({ routeFlockId: "a", selectedId: "b" })).toBe("a");
  });

  test("selection on Logs (no href, no pending): the selection", () => {
    expect(resolve({ selectedId: "b", routeFlockId: null })).toBe("b");
  });
});

describe("remount with a stored selection (cached server prop is stale)", () => {
  test("stored B beats the stale prop A", () => {
    const selectedId = selectedFlockSnapshot("b", "a");
    expect(resolve({ selectedId, defaultFlockId: "c" })).toBe("b");
  });

  test("a stored id that is no longer owned falls back past the stale prop to the default", () => {
    const selectedId = selectedFlockSnapshot("gone", "a");
    expect(resolve({ selectedId, defaultFlockId: "c" })).toBe("c");
  });

  test("the route's flock still wins over a stored selection", () => {
    const selectedId = selectedFlockSnapshot("b", "a");
    expect(resolve({ routeFlockId: "c", selectedId })).toBe("c");
  });

  test("nothing stored: the server prop applies as before", () => {
    expect(resolve({ selectedId: selectedFlockSnapshot(null, "a"), defaultFlockId: "c" })).toBe("a");
  });
});

describe("effectivePending", () => {
  const P: PendingSwitch = { id: "b", fromPathname: "/app/flocks/a", fromSearch: "?statsRange=30" };

  test("pending: the switch shows while its navigation is in flight", () => {
    const id = effectivePending(P, { pathname: "/app/flocks/a", search: "?statsRange=30" }, true);
    expect(id).toBe("b");
    expect(resolve({ pendingId: id, routeFlockId: "a", selectedId: "b" })).toBe("b");
  });

  test("transition settled without moving: null", () => {
    expect(effectivePending(P, { pathname: "/app/flocks/a", search: "?statsRange=30" }, false)).toBeNull();
  });

  test("completed: null, and the route resolves to the new flock anyway", () => {
    const id = effectivePending(P, { pathname: "/app/flocks/b", search: "?statsRange=30" }, true);
    expect(id).toBeNull();
    expect(resolve({ pendingId: id, routeFlockId: "b", selectedId: "b" })).toBe("b");
  });

  test("A to B then a same-path query replace: null, the route wins", () => {
    const id = effectivePending(P, { pathname: "/app/flocks/a", search: "?statsRange=7" }, true);
    expect(id).toBeNull();
    expect(resolve({ pendingId: id, routeFlockId: "a", selectedId: "b" })).toBe("a");
  });

  test("interrupted navigation to Logs: null, the selection, not the stale route", () => {
    const id = effectivePending(P, { pathname: "/app/logs", search: "" }, true);
    expect(id).toBeNull();
    expect(resolve({ pendingId: id, routeFlockId: null, selectedId: "b" })).toBe("b");
  });

  test("a later unrelated flock navigation: null, that flock", () => {
    const id = effectivePending(P, { pathname: "/app/flocks/c", search: "" }, true);
    expect(id).toBeNull();
    expect(resolve({ pendingId: id, routeFlockId: "c", selectedId: "b" })).toBe("c");
  });

  test("a pending flock deleted meanwhile is ignored and the route wins", () => {
    const gone: PendingSwitch = { ...P, id: "gone" };
    const id = effectivePending(gone, { pathname: "/app/flocks/a", search: "?statsRange=30" }, true);
    expect(id).toBe("gone");
    expect(resolve({ pendingId: id, routeFlockId: "a", selectedId: "gone" })).toBe("a");
  });

  test("no pending: null", () => {
    expect(effectivePending(null, { pathname: "/app/flocks/a", search: "" }, true)).toBeNull();
  });
});

describe("reconcileFlockSelection", () => {
  test("cached flock-A page with prop A and stored B: the store becomes A, cookie already A", () => {
    const currentId = resolve({ routeFlockId: "a", selectedId: selectedFlockSnapshot("b", "a") });
    expect(currentId).toBe("a");
    expect(reconcileFlockSelection(currentId, "b", "a")).toEqual({ store: "a", cookie: null });
  });

  test("the live cookie differs from the resolved flock: write it", () => {
    expect(reconcileFlockSelection("a", "b", "b")).toEqual({ store: "a", cookie: "a" });
    expect(reconcileFlockSelection("a", null, null)).toEqual({ store: "a", cookie: "a" });
  });

  test("everything agrees: nothing to write", () => {
    expect(reconcileFlockSelection("a", "a", "a")).toEqual({ store: null, cookie: null });
  });

  test("no resolved flock: nothing to write", () => {
    expect(reconcileFlockSelection(null, "b", "b")).toEqual({ store: null, cookie: null });
  });
});

describe("Homestead ?flock (old Logs / Expenses bookmarks)", () => {
  test("an owned ?flock wins over the cookie", () => {
    expect(resolve({ routeFlockId: flockIdFromLocation("/app/history", "?flock=a"), selectedId: "b" })).toBe("a");
  });

  test("a foreign ?flock falls through to the cookie", () => {
    expect(resolve({ routeFlockId: flockIdFromLocation("/app/history", "?flock=zz"), selectedId: "b" })).toBe("b");
  });

  test("cached remount: ?flock sticks for the bare Today / Trends that follow; an explicit switch replaces it", () => {
    // Cached cookie prop a, store b, location /app/history?flock=a.
    const store = { id: "b" as string | null, cookie: "b" as string | null };
    const step = (pathname: string, search: string) =>
      resolve({
        routeFlockId: flockIdFromLocation(pathname, search),
        selectedId: selectedFlockSnapshot(store.id, "a"),
      });

    expect(selectedFlockSnapshot(store.id, "a")).toBe("b");
    const onHistory = step("/app/history", "?flock=a");
    expect(onHistory).toBe("a");
    const write = reconcileFlockSelection(onHistory, store.id, store.cookie);
    expect(write).toEqual({ store: "a", cookie: "a" });
    store.id = write.store ?? store.id;
    store.cookie = write.cookie ?? store.cookie;

    expect(step("/app/trends", "")).toBe("a");
    expect(step("/app", "")).toBe("a");

    // Explicit switch on the ?flock page: select(c, href) sets the store and goes to the bare path.
    expect(flockSwitchHref("/app/history", "?flock=a", "c")).toBe("/app/history");
    store.id = "c";
    expect(step("/app/history", "")).toBe("c");
  });
});

describe("shouldWriteFlockCookie", () => {
  test("writes when the current flock differs from the cookie", () => {
    expect(shouldWriteFlockCookie("a", "b")).toBe(true);
    expect(shouldWriteFlockCookie("a", null)).toBe(true);
  });

  test("no write when equal or when there is no current flock", () => {
    expect(shouldWriteFlockCookie("a", "a")).toBe(false);
    expect(shouldWriteFlockCookie(null, "b")).toBe(false);
  });
});

describe("toShellFlocks", () => {
  test("keeps id and name only, in order", () => {
    const rows = [
      { id: "b", name: "Bees", userId: "u1", imageUrl: "x" },
      { id: "a", name: "Hens", userId: "u1", imageUrl: "y" },
    ];
    expect(toShellFlocks(rows)).toEqual([
      { id: "b", name: "Bees" },
      { id: "a", name: "Hens" },
    ]);
  });
});
