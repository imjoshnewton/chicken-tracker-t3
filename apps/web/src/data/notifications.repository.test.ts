import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { markNotificationAsRead } = await import("./notifications.repository");
const builder = drizzle.mock() as never;

describe("notifications repository", () => {
  test("markNotificationAsRead only matches the user's own notification", () => {
    const { sql, params } = markNotificationAsRead(builder, "n1", "u1").toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain("returning");
    expect(params).toContain("n1");
    expect(params).toContain("u1");
  });
});
