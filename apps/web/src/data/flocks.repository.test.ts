import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@lib/db/schema-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const repo = await import("./flocks.repository");
const builder = drizzle.mock({ schema }) as never;

describe("flockCascadeDeletes", () => {
  test("five deletes scoped to the flock and its owner, the flock last", () => {
    const statements = repo.flockCascadeDeletes(builder, "f1", "u1").map((q) => q.toSQL());
    expect(statements).toHaveLength(5);
    for (const { sql, params } of statements) {
      expect(sql.startsWith("delete from")).toBe(true);
      expect(params).toContain("f1");
      expect(params).toContain("u1");
    }
    const tables = statements.map(({ sql }) => sql.match(/^delete from "([^"]+)"/)?.[1]);
    expect(tables).toEqual([
      "flocknerd_EggLog",
      "flocknerd_Expense",
      "flocknerd_Breed",
      "flocknerd_Task",
      "flocknerd_Flock",
    ]);
    for (const { sql } of statements.slice(0, 4)) {
      expect(sql).toContain('"flockId" = $1');
      expect(sql).toContain('"flockId" in (select');
      expect(sql).toContain('from "flocknerd_Flock"');
    }
    const flockDelete = statements[4]!;
    expect(flockDelete.sql).toContain('"id" = $1');
    expect(flockDelete.sql).toContain('"userId" = $2');
    expect(flockDelete.params).toEqual(["f1", "u1"]);
  });
});

describe("ownedFlockQuery", () => {
  test("selects the flock only when it belongs to the user", () => {
    const { sql, params } = repo.ownedFlockQuery(builder, "f1", "u1").toSQL();
    expect(sql).toContain('"id" = $1');
    expect(sql).toContain('"userId" = $2');
    expect(params).toEqual(["f1", "u1", 1]);
  });
});
