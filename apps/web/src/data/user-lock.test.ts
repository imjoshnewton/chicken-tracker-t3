import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";

// A recording fake transaction: `execute` renders the statement, `select` resolves to `rows`.
type Statement = { kind: "execute"; sql: string; params: unknown[]; on: unknown } | { kind: "select"; on: unknown };

const dialect = new PgDialect();
let statements: Statement[] = [];
let rows: Array<Record<string, unknown>> = [];

function fakeTx(name: string) {
  const tx: Record<string, unknown> = { name };
  tx.execute = async (query: SQL) => {
    const { sql, params } = dialect.sqlToQuery(query);
    statements.push({ kind: "execute", sql, params, on: tx });
    return { rows: [] };
  };
  tx.select = () => ({
    from: () => ({
      where: () => ({
        limit: async () => {
          statements.push({ kind: "select", on: tx });
          return rows;
        },
      }),
    }),
  });
  return tx;
}

const rootDb = { name: "root" };
let opened: Array<Record<string, unknown>> = [];
const runTransaction = mock(async (fn: (tx: unknown) => Promise<unknown>) => {
  const tx = fakeTx(`tx${opened.length + 1}`);
  opened.push(tx);
  return fn(tx);
});

mock.module("@lib/db", () => ({ db: rootDb, sql: {} }));
mock.module("@lib/db/utils", () => ({ runTransaction }));

const { withUserLock, withUserWriteLock, withClerkIdentityLock, userLockSql } = await import("./user-lock");

const live = { id: "u1", clerkId: "c1", secondaryClerkId: null, deletionRequestedAt: null };
const tombstoned = { ...live, deletionRequestedAt: "2026-12-03 10:00:00.000" };

async function rejection(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return error as TRPCError;
}

beforeEach(() => {
  statements = [];
  rows = [live];
  opened = [];
  runTransaction.mockClear();
});

describe("userLockSql", () => {
  test("is a transaction-scoped advisory lock keyed on the user", () => {
    const { sql, params } = dialect.sqlToQuery(userLockSql("u1"));
    expect(sql).toBe("select pg_advisory_xact_lock(hashtextextended($1, 0))");
    expect(params).toEqual(["flocknerd:user:u1"]);
  });
});

describe("withUserWriteLock", () => {
  test("locks first, then reads the user on the same transaction", async () => {
    await withUserWriteLock(rootDb as never, "u1", async () => "ok");
    expect(statements).toHaveLength(2);
    const [lock, read] = statements;
    expect(lock).toMatchObject({ kind: "execute" });
    expect(lock?.kind === "execute" && lock.sql).toContain("pg_advisory_xact_lock");
    expect(lock?.kind === "execute" && lock.params).toContain("flocknerd:user:u1");
    expect(read).toMatchObject({ kind: "select" });
    expect(read?.on).toBe(lock?.on);
  });

  test("a live row runs fn once with the transaction", async () => {
    const fn = mock(async (_tx: unknown) => "done");
    expect(await withUserWriteLock(rootDb as never, "u1", fn)).toBe("done");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]?.[0]).toBe(opened[0]);
  });

  test("a tombstoned row is FORBIDDEN and fn never runs", async () => {
    rows = [tombstoned];
    const fn = mock(async () => "done");
    const error = await rejection(withUserWriteLock(rootDb as never, "u1", fn));
    expect(error.code).toBe("FORBIDDEN");
    expect(error.message).toBe(ACCOUNT_DELETION_PENDING);
    expect(fn).not.toHaveBeenCalled();
  });

  test("a missing row is FORBIDDEN and fn never runs", async () => {
    rows = [];
    const fn = mock(async () => "done");
    const error = await rejection(withUserWriteLock(rootDb as never, "u1", fn));
    expect(error.code).toBe("FORBIDDEN");
    expect(error.message).toBe(ACCOUNT_DELETION_PENDING);
    expect(fn).not.toHaveBeenCalled();
  });

  test('ifTombstoned "skip" returns { skipped: true } without running fn', async () => {
    const fn = mock(async () => "done");
    rows = [tombstoned];
    expect(await withUserWriteLock(rootDb as never, "u1", fn, { ifTombstoned: "skip" })).toEqual({ skipped: true });
    rows = [];
    expect(await withUserWriteLock(rootDb as never, "u1", fn, { ifTombstoned: "skip" })).toEqual({ skipped: true });
    expect(fn).not.toHaveBeenCalled();
  });

  test("given a transaction it joins it and never opens another", async () => {
    const tx = fakeTx("given");
    const fn = mock(async (_tx: unknown) => "done");
    await withUserWriteLock(tx as never, "u1", fn);
    expect(runTransaction).not.toHaveBeenCalled();
    expect(fn.mock.calls[0]?.[0]).toBe(tx);
    expect(statements.every((s) => s.on === tx)).toBe(true);
  });

  test("reentrant on a transaction that already holds the user: no second lock, the row is re-read", async () => {
    await withUserWriteLock(rootDb as never, "u1", async (tx) =>
      withUserWriteLock(tx, "u1", async (inner) => {
        expect(inner).toBe(tx);
        return "inner";
      }),
    );
    expect(runTransaction).toHaveBeenCalledTimes(1);
    expect(statements.map((s) => s.kind)).toEqual(["execute", "select", "select"]);
  });

  test("a different user on the same transaction is locked on that transaction", async () => {
    await withUserWriteLock(rootDb as never, "u1", async (tx) => withUserWriteLock(tx, "u2", async () => "x"));
    expect(runTransaction).toHaveBeenCalledTimes(1);
    const locks = statements.filter((s) => s.kind === "execute");
    expect(locks.map((s) => s.kind === "execute" && s.params[0])).toEqual(["flocknerd:user:u1", "flocknerd:user:u2"]);
    expect(locks.every((s) => s.on === opened[0])).toBe(true);
  });

  test("a held lock on one transaction says nothing about another", async () => {
    const a = fakeTx("a");
    const b = fakeTx("b");
    await withUserLock(a as never, "u1", async () => withUserLock(b as never, "u1", async () => null));
    const locks = statements.filter((s) => s.kind === "execute");
    expect(locks.map((s) => s.on)).toEqual([a, b]);
  });
});

describe("withUserLock", () => {
  test("passes the row (or null) to fn, tombstoned or not", async () => {
    rows = [tombstoned];
    expect(await withUserLock(rootDb as never, "u1", async (_tx, row) => row)).toEqual(tombstoned);
    rows = [];
    expect(await withUserLock(rootDb as never, "u1", async (_tx, row) => row)).toBeNull();
  });
});

describe("withClerkIdentityLock", () => {
  test("locks each id once, sorted, then runs fn on the transaction", async () => {
    const fn = mock(async (_tx: unknown) => "ok");
    expect(await withClerkIdentityLock(rootDb as never, ["c2", "c1", "c2"], fn)).toBe("ok");
    expect(statements.map((s) => s.kind === "execute" && s.params[0])).toEqual(["flocknerd:clerk:c1", "flocknerd:clerk:c2"]);
    expect(fn.mock.calls[0]?.[0]).toBe(opened[0]);
  });

  test("skips ids the transaction already holds and never opens a nested transaction", async () => {
    await withClerkIdentityLock(rootDb as never, ["c1"], async (tx) =>
      withClerkIdentityLock(tx, ["c1", "c3"], async () => null),
    );
    expect(runTransaction).toHaveBeenCalledTimes(1);
    expect(statements.map((s) => s.kind === "execute" && s.params[0])).toEqual(["flocknerd:clerk:c1", "flocknerd:clerk:c3"]);
  });
});
