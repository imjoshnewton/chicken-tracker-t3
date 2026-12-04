import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";

mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { getNotificationsByUserId, markNotificationAsRead } = await import("./notifications.repository");
const builder = drizzle.mock() as never;

describe("notifications repository", () => {
  test("markNotificationAsRead only matches the user's own notification", () => {
    const { sql, params } = markNotificationAsRead(builder, "n1", "u1").toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain("returning");
    expect(params).toContain("n1");
    expect(params).toContain("u1");
  });

  test("getNotificationsByUserId returns every unread notification, not only the newest 10", () => {
    const { sql, params } = getNotificationsByUserId(builder, "u1").toSQL();
    // Unread rows older than the 10 newest must be listed, or the bell's dot can never be cleared.
    expect(sql).toMatch(/"read" = \$\d+ or "flocknerd_Notification"\."id" in \(select/);
    expect(sql).toMatch(/order by "flocknerd_Notification"\."date" desc limit \$\d+\)+ order by/);
    expect(params.filter((p) => p === "u1")).toHaveLength(2);
    expect(params).toContain(false);
    expect(params).toContain(10);
    expect(params).toContain(100);
  });
});
