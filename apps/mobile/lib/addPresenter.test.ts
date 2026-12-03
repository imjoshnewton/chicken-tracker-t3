import { describe, expect, it } from "bun:test";

import { addPresenterReducer, type AddPresenterState } from "./addPresenter";

const closed: AddPresenterState = { open: null };

describe("addPresenterReducer", () => {
  it("keeps the form sheet chosen at a wide open through a narrowing resize", () => {
    let s = addPresenterReducer(closed, { type: "open", width: 1194 });
    expect(s.open).toBe("formSheet");
    s = addPresenterReducer(s, { type: "resize", width: 600 });
    expect(s.open).toBe("formSheet");
    const again = addPresenterReducer(s, { type: "open", width: 600 });
    expect(again).toBe(s);
    s = addPresenterReducer(s, { type: "dismissed" });
    expect(s.open).toBeNull();
  });

  it("keeps the bottom sheet chosen at a narrow open through a widening resize", () => {
    let s = addPresenterReducer(closed, { type: "open", width: 600 });
    expect(s.open).toBe("sheet");
    s = addPresenterReducer(s, { type: "resize", width: 1194 });
    expect(s.open).toBe("sheet");
    s = addPresenterReducer(s, { type: "dismissed" });
    expect(s.open).toBeNull();
    expect(addPresenterReducer(s, { type: "open", width: 1194 }).open).toBe("formSheet");
  });

  it("switches at 780 pt", () => {
    expect(addPresenterReducer(closed, { type: "open", width: 779 }).open).toBe("sheet");
    expect(addPresenterReducer(closed, { type: "open", width: 780 }).open).toBe("formSheet");
  });

  it("never changes state on resize, open or closed", () => {
    expect(addPresenterReducer(closed, { type: "resize", width: 1194 })).toBe(closed);
  });
});
