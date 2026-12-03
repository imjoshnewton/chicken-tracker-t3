import { describe, expect, it } from "bun:test";
import { addButtonAction } from "./addButton";

describe("addButtonAction", () => {
  it("opens with a flock", () => {
    expect(addButtonAction({ flockId: "a", isLoading: false, error: null })).toBe("open");
  });
  it("reports loading", () => {
    expect(addButtonAction({ flockId: null, isLoading: true, error: null })).toBe("loading");
  });
  it("reports a load error", () => {
    expect(addButtonAction({ flockId: null, isLoading: false, error: new Error("x") })).toBe("error");
  });
  it("says no flock only once loaded with none", () => {
    expect(addButtonAction({ flockId: null, isLoading: false, error: null })).toBe("noFlock");
  });
});
