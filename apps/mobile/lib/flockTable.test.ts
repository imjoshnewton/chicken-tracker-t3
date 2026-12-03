import { describe, expect, test } from "bun:test";

import { flockTableLayout } from "./flockTable";

describe("flockTableLayout", () => {
  test("columns from 560 pt of content at up to 1.35x text", () => {
    expect(flockTableLayout(560, 1)).toBe("columns");
    expect(flockTableLayout(559, 1)).toBe("stacked");
    expect(flockTableLayout(800, 1.35)).toBe("columns");
    expect(flockTableLayout(800, 1.4)).toBe("stacked");
  });

  test("an unmeasured or invalid width stacks", () => {
    expect(flockTableLayout(0, 1)).toBe("stacked");
    expect(flockTableLayout(Number.NaN, 1)).toBe("stacked");
  });
});
