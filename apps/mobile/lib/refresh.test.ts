import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

import { fetchAfterSave } from "./refresh";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

const key = ["stats.getDailyTotals", { input: { flockId: "f1", from: "2026-11-26", to: "2026-12-04" } }];

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const reads: ReturnType<typeof deferred<string>>[] = [];
  const queryFn = () => {
    const d = deferred<string>();
    reads.push(d);
    return d.promise;
  };
  const exact = {
    cancel: () => client.cancelQueries({ queryKey: key, exact: true }),
    fetch: () => client.fetchQuery({ queryKey: key, queryFn, staleTime: 0 }),
  };
  return { client, reads, queryFn, exact };
}

describe("fetchAfterSave", () => {
  it("a plain fetch reuses a read started before the save (the bug being fixed)", async () => {
    const { reads, exact } = setup();
    const before = exact.fetch();
    const after = exact.fetch();
    expect(reads.length).toBe(1);
    reads[0]!.resolve("stale");
    expect(await after).toBe("stale");
    await before;
  });

  it("starts a fresh read: a pre-save read that resolves later is neither returned nor cached", async () => {
    const { client, reads, exact } = setup();
    const before = exact.fetch().catch((e: unknown) => e);
    expect(reads.length).toBe(1);

    const after = fetchAfterSave(exact);
    await settle();
    expect(reads.length).toBe(2);

    reads[1]!.resolve("fresh");
    expect(await after).toBe("fresh");
    // The read from before the save lands last, with stale data.
    reads[0]!.resolve("stale");
    await before;
    await settle();
    expect(client.getQueryData(key)).toBe("fresh");
  });

  it("rejects when the fresh read fails", async () => {
    const { reads, exact } = setup();
    const after = fetchAfterSave(exact);
    await settle();
    reads[0]!.reject(new Error("offline"));
    await expect(after).rejects.toThrow("offline");
  });

  it("with nothing in flight it just fetches", async () => {
    const { client, reads, exact } = setup();
    client.setQueryData(key, "old");
    const after = fetchAfterSave(exact);
    await settle();
    expect(reads.length).toBe(1);
    reads[0]!.resolve("fresh");
    expect(await after).toBe("fresh");
  });
});
