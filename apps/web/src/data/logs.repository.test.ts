import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { deleteLog, getFlockLogPage, ownedLogFlockIdQuery, updateLog } = await import("./logs.repository");
const builder = drizzle.mock() as never;

describe("logs repository", () => {
  test("deleteLog only matches logs in the user's own flocks", () => {
    const { sql, params } = deleteLog(builder, "l1", "u1").toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain('"flockId" in (select');
    expect(sql).toContain("returning");
    expect(params).toEqual(["l1", "u1"]);
  });

  test("getFlockLogPage orders by date then id, newest first", () => {
    const { sql, params } = getFlockLogPage(builder, "f1", 50, 26).toSQL();
    expect(sql).toMatch(/order by "[^"]+"\."date" desc, "[^"]+"\."id" desc/);
    expect(sql).toContain("limit");
    expect(sql).toContain("offset");
    expect(params).toEqual(["f1", 26, 50]);
  });

  test("updateLog only matches logs in the user's own flocks and never moves the log", () => {
    const { sql, params } = updateLog(builder, "l1", "u1", {
      date: "2026-12-01",
      count: 4,
      breedId: null,
      notes: null,
    }).toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain('"flockId" in (select');
    expect(sql).toContain("returning");
    expect(params).toContain("l1");
    expect(params).toContain("u1");
    const setClause = sql.slice(sql.indexOf(" set "), sql.indexOf(" where "));
    expect(setClause).not.toContain('"flockId" =');
    expect(setClause).toContain('"date" =');
    expect(setClause).toContain('"count" =');
    expect(setClause).toContain('"breedId" =');
    expect(setClause).toContain('"notes" =');
  });

  test("getOwnedLogFlockId reads the log's flock only through a flock of the user", () => {
    const { sql, params } = ownedLogFlockIdQuery(builder, "l1", "u1").toSQL();
    expect(sql).toContain('"flockId"');
    expect(sql).toContain("join");
    expect(sql).toContain('"userId"');
    expect(params).toEqual(["l1", "u1", false, 1]);
  });

  test("updateLog and its flock lookup never match a log in a deleted flock", () => {
    for (const query of [
      updateLog(builder, "l1", "u1", { date: "2026-12-01", count: 4, breedId: null, notes: null }),
      ownedLogFlockIdQuery(builder, "l1", "u1"),
    ]) {
      const { sql, params } = query.toSQL();
      const match = /"flocknerd_Flock"\."deleted" = \$(\d+)/.exec(sql);
      expect(match).not.toBeNull();
      expect(params[Number(match![1]) - 1]).toBe(false);
    }
  });
});
