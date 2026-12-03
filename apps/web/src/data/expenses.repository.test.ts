import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { deleteExpense, getFlockExpensePage, updateExpense } = await import("./expenses.repository");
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

  test("updateExpense only matches expenses in the user's own flocks and never moves the expense", () => {
    const { sql, params } = updateExpense(builder, "e1", "u1", {
      date: "2026-12-01",
      amount: 12.5,
      category: "feed",
      memo: null,
    }).toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain('"flockId" in (select');
    expect(sql).toContain("returning");
    expect(params).toContain("e1");
    expect(params).toContain("u1");
    const setClause = sql.slice(sql.indexOf(" set "), sql.indexOf(" where "));
    expect(setClause).not.toContain('"flockId" =');
    expect(setClause).toContain('"date" =');
    expect(setClause).toContain('"amount" =');
    expect(setClause).toContain('"category" =');
    expect(setClause).toContain('"memo" =');
  });

  test("updateExpense never matches an expense in a deleted flock", () => {
    const { sql, params } = updateExpense(builder, "e1", "u1", {
      date: "2026-12-01",
      amount: 12.5,
      category: "feed",
      memo: null,
    }).toSQL();
    const subquery = sql.slice(sql.indexOf('"flockId" in (select'));
    expect(subquery).toMatch(/"flocknerd_Flock"\."deleted" = \$\d+/);
    const index = Number(/"flocknerd_Flock"\."deleted" = \$(\d+)/.exec(subquery)![1]) - 1;
    expect(params[index]).toBe(false);
  });
});
