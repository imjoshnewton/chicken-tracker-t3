import { describe, expect, mock, test } from "bun:test";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@lib/db/schema-postgres";

// The repository only needs a query builder: no connection is made.
mock.module("@lib/db", () => ({ db: {}, sql: {} }));

const { ownedFlockWithBreedsQuery } = await import("./onboarding.repository");
const builder = drizzle.mock({ schema }) as never;

describe("onboarding repository", () => {
  test("getOwnedFlockWithBreeds reads only the user's own active flock, with every breed", () => {
    const { sql, params } = ownedFlockWithBreedsQuery(builder, "f1", "u1").toSQL();
    expect(sql).toContain('"userId"');
    expect(sql).toContain('"deleted"');
    expect(params).toContain("f1");
    expect(params).toContain("u1");
    // Only the flock is filtered on "deleted": soft-deleted breeds come back flagged.
    const start = sql.indexOf('from "flocknerd_Breed"');
    expect(start).toBeGreaterThan(-1);
    const breeds = sql.slice(start, sql.indexOf(" on true", start));
    expect(breeds).toContain('"flockId" =');
    expect(breeds).not.toContain('"deleted" =');
    expect(sql.match(/"deleted" =/g)).toHaveLength(1);
    expect(sql).toMatch(/"flock"\."deleted" = \$\d/);
  });
});
