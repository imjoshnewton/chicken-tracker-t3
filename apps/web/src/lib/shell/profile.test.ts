import { describe, expect, test } from "bun:test";
import { shellProfile } from "./profile";

describe("shellProfile", () => {
  test("the app's own name wins over Clerk's", () => {
    expect(shellProfile({ name: "Zed Farm", image: null, email: "j@x.com" }, "Josh Newton")).toEqual({
      name: "Zed Farm",
      initial: "Z",
      image: null,
    });
  });

  test("no app name: Clerk's full name", () => {
    const p = shellProfile({ name: null, image: null, email: "j@x.com" }, "Josh Newton");
    expect(p.name).toBe("Josh Newton");
    expect(p.initial).toBe("J");
  });

  test("neither: the email", () => {
    const p = shellProfile({ name: null, image: null, email: "j@x.com" }, null);
    expect(p.name).toBe("j@x.com");
    expect(p.initial).toBe("J");
  });

  test("only http(s) photos are shown", () => {
    expect(shellProfile({ name: "A", image: "file:///x", email: null }, null).image).toBeNull();
    expect(shellProfile({ name: "A", image: "https://img.clerk.com/a", email: null }, null).image).toBe(
      "https://img.clerk.com/a",
    );
  });
});
