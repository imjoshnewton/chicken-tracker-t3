import { describe, expect, it } from "bun:test";
import { tabLayoutFor } from "./tabLayout";

describe("tabLayoutFor", () => {
  it("hides inactive labels on narrow phones", () => {
    expect(tabLayoutFor(320, 3).showInactiveLabels).toBe(false);
    expect(tabLayoutFor(359, 3).showInactiveLabels).toBe(false);
  });
  it("hides inactive labels with more than three tabs at any width", () => {
    expect(tabLayoutFor(390, 4).showInactiveLabels).toBe(false);
    expect(tabLayoutFor(1024, 4).showInactiveLabels).toBe(false);
  });
  it("shows them from 360 pt with three tabs", () => {
    expect(tabLayoutFor(360, 3).showInactiveLabels).toBe(true);
    expect(tabLayoutFor(390, 3).showInactiveLabels).toBe(true);
  });
});
