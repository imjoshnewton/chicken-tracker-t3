import { describe, expect, it } from "bun:test";
import { ZIP3_LATITUDE, flockLatitude, latitudeForZip, normalizeZip } from "./location";

describe("latitudeForZip", () => {
  it("trims surrounding whitespace", () => {
    expect(latitudeForZip(" 15301 ")).toBe(latitudeForZip("15301"));
    expect(latitudeForZip(" 15301")).not.toBeNull();
  });
  it("resolves Pennsylvania", () => {
    expect(Math.abs(latitudeForZip("15301")! - 40.2)).toBeLessThan(0.5);
  });
  it("resolves Alaska and Florida", () => {
    expect(latitudeForZip("99501")!).toBeGreaterThan(60);
    expect(latitudeForZip("33101")!).toBeLessThan(27);
  });
  it("returns null for empty, malformed or unknown", () => {
    for (const z of ["", null, "abcde", "1530", "00000"] as const) {
      expect(latitudeForZip(z)).toBeNull();
    }
  });
});

describe("flockLatitude", () => {
  it("falls back to the default", () => {
    expect(flockLatitude(null)).toBe(40);
  });
});

describe("normalizeZip", () => {
  it("trims valid ZIPs", () => {
    expect(normalizeZip(" 15301 ")).toEqual({ ok: true, zip: "15301" });
  });
  it("rejects ZIP+4 and short input", () => {
    expect(normalizeZip("15301-1234")).toEqual({ ok: false });
    expect(normalizeZip("1530")).toEqual({ ok: false });
  });
  it("accepts empty", () => {
    expect(normalizeZip("")).toEqual({ ok: true, zip: "" });
  });
});

describe("ZIP3_LATITUDE", () => {
  it("covers most prefixes", () => {
    expect(Object.keys(ZIP3_LATITUDE).length).toBeGreaterThan(850);
  });
});
