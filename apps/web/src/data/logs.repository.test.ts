import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { deleteLog, getFlockLogPage } = await import("./logs.repository");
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
});
