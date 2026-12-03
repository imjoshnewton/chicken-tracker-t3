import { describe, expect, it } from "bun:test";
import { tabLayoutFor, visibleTabRoutes } from "./tabLayout";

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

describe("visibleTabRoutes", () => {
  const keys = ["index", "trends", "history", "settings", "logs", "expenses"];
  const routes = keys.map((key) => ({ key }));
  const hidden = (r: { key: string }) => r.key === "settings" || r.key === "logs" || r.key === "expenses";
  it("drops hidden routes and keeps order", () => {
    expect(visibleTabRoutes(routes, hidden).map((r) => r.key)).toEqual(["index", "trends", "history"]);
  });
  it("returns three routes, so a 390 pt bar shows inactive labels", () => {
    const visible = visibleTabRoutes(routes, hidden);
    expect(visible).toHaveLength(3);
    expect(tabLayoutFor(390, visible.length).showInactiveLabels).toBe(true);
  });
  it("keeps everything when nothing is hidden", () => {
    expect(visibleTabRoutes(routes, () => false)).toHaveLength(6);
  });
});
