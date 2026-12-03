import { describe, expect, test } from "bun:test";
import { IMAGE_MAX_BYTES, UPLOADABLE_IMAGE_TYPES, imageExtension } from "./photo";

describe("photo limits", () => {
  test("imageExtension maps uploadable types and refuses the rest", () => {
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("image/png")).toBe("png");
    expect(imageExtension("image/heic")).toBeNull();
    expect(imageExtension("toString")).toBeNull();
  });
  test("max size is 5 MiB", () => {
    expect(IMAGE_MAX_BYTES).toBe(5242880);
  });
  test("the uploadable types are the four keys", () => {
    expect([...UPLOADABLE_IMAGE_TYPES]).toEqual(["image/png", "image/jpeg", "image/gif", "image/webp"]);
  });
});
