import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@lib/db/schema-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const repo = await import("./account.repository");
const builder = drizzle.mock({ schema }) as never;

describe("account repository", () => {
  test("userChildDeletes: nine deletes of the user's rows, flocks last, deleted flocks included", () => {
    const statements = repo.userChildDeletes(builder, "u1").map((q) => q.toSQL());
    expect(statements).toHaveLength(9);
    for (const { sql, params } of statements) {
      expect(sql.startsWith("delete from")).toBe(true);
      expect(params).toContain("u1");
      expect(sql).not.toContain('"deleted" =');
    }
    const tables = statements.map(({ sql }) => sql.match(/^delete from "([^"]+)"/)?.[1]);
    expect(tables).toEqual([
      "flocknerd_EggLog",
      "flocknerd_Expense",
      "flocknerd_Breed",
      "flocknerd_Task",
      "flocknerd_Task",
      "flocknerd_Notification",
      "flocknerd_Session",
      "flocknerd_Account",
      "flocknerd_Flock",
    ]);
    for (const { sql } of statements.slice(0, 4)) {
      expect(sql).toContain('"flockId" in (select');
      expect(sql).toContain('from "flocknerd_Flock"');
    }
    for (const { sql } of statements.slice(4)) {
      expect(sql).toContain('"userId" = $1');
    }
  });

  test("deleteTombstonedUser deletes only a tombstoned row", () => {
    const { sql, params } = repo.deleteTombstonedUserQuery(builder, "u1").toSQL();
    expect(sql.startsWith('delete from "flocknerd_User"')).toBe(true);
    expect(sql).toContain('"deletionRequestedAt" is not null');
    expect(sql).toContain("returning");
    expect(params).toEqual(["u1"]);
  });

  test("markDeletionRequested keeps the first request time", () => {
    const { sql, params } = repo.markDeletionRequestedQuery(builder, "u1", "2026-12-03T10:00:00.000Z").toSQL();
    expect(sql.startsWith('update "flocknerd_User"')).toBe(true);
    expect(sql.toLowerCase()).toContain('coalesce("flocknerd_user"."deletionrequestedat"');
    expect(sql).toContain("returning");
    expect(params).toContain("u1");
    expect(params).toContain("2026-12-03T10:00:00.000Z");
  });

  test("findUserForDeletion matches either Clerk id column, tombstoned or not", () => {
    const { sql, params } = repo.findUserForDeletionQuery(builder, "c1").toSQL();
    expect(sql).toContain('"clerkId" = $1');
    expect(sql).toContain('"secondaryClerkId" = $2');
    expect(sql).not.toMatch(/where[^]*"deletionRequestedAt"/);
    expect(params).toEqual(["c1", "c1", 1]);
  });

  test("findTombstoneByEmail matches the email on tombstoned rows only", () => {
    const { sql, params } = repo.findTombstoneByEmailQuery(builder, "a@b.co").toSQL();
    expect(sql).toContain('"email" = $1');
    expect(sql).toContain('"deletionRequestedAt" is not null');
    expect(params).toContain("a@b.co");
  });

  test("findStaleTombstones: ids older than the cutoff, oldest first, limited", () => {
    const { sql, params } = repo.findStaleTombstonesQuery(builder, "2026-11-01T00:00:00.000Z", 25).toSQL();
    expect(sql).toContain('"deletionRequestedAt" < $1');
    expect(sql).toMatch(/order by "flocknerd_User"\."deletionRequestedAt" asc/);
    expect(params).toEqual(["2026-11-01T00:00:00.000Z", 25]);
  });

  test("findUserByEmail matches the email, tombstoned or not", () => {
    const { sql, params } = repo.findUserByEmailQuery(builder, "a@b.co").toSQL();
    expect(sql).toContain('"email" = $1');
    expect(sql).not.toMatch(/where[^]*"deletionRequestedAt"/);
    expect(params).toEqual(["a@b.co", 1]);
  });
});
