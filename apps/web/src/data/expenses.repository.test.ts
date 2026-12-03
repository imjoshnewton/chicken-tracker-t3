import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { deleteExpense, getFlockExpensePage } = await import("./expenses.repository");
const builder = drizzle.mock() as never;

describe("expenses repository", () => {
  test("deleteExpense only matches expenses in the user's own flocks", () => {
    const { sql, params } = deleteExpense(builder, "e1", "u1").toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain('"flockId" in (select');
    expect(sql).toContain("returning");
    expect(params).toEqual(["e1", "u1"]);
  });

  test("getFlockExpensePage orders by date then id, newest first", () => {
    const { sql, params } = getFlockExpensePage(builder, "f1", 50, 26).toSQL();
    expect(sql).toMatch(/order by "[^"]+"\."date" desc, "[^"]+"\."id" desc/);
    expect(sql).toContain("limit");
    expect(sql).toContain("offset");
    expect(params).toEqual(["f1", 26, 50]);
  });
});
