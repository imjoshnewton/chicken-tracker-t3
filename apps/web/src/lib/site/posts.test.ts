import { describe, expect, test } from "bun:test";

import { formatPostDate } from "./posts";

describe("formatPostDate", () => {
  test("prints the front-matter day, whatever the time zone", () => {
    expect(formatPostDate("2024-09-17")).toBe("September 17, 2024");
    expect(formatPostDate("2023-01-01")).toBe("January 1, 2023");
  });
});
