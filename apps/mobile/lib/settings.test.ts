import { describe, expect, it } from "bun:test";
import {
  APPEARANCE_OPTIONS,
  PRIVACY_POLICY_URL,
  appVersion,
  appearanceLabel,
  defaultFlockLabel,
  profileInitial,
  profileName,
  signInMethodLabel,
} from "./settings";

describe("signInMethodLabel", () => {
  it("names Apple and Google", () => {
    expect(signInMethodLabel(["oauth_apple"], "a@b.c")).toBe("Signed in with Apple");
    expect(signInMethodLabel(["google"], "a@b.c")).toBe("Signed in with Google");
    expect(signInMethodLabel(["oauth_google"], null)).toBe("Signed in with Google");
  });
  it("falls back to the email, then a plain label", () => {
    expect(signInMethodLabel([], "a@b.c")).toBe("a@b.c");
    expect(signInMethodLabel([], null)).toBe("Signed in");
    expect(signInMethodLabel(["email_code"], "")).toBe("Signed in");
  });
});

describe("profileName", () => {
  it("prefers full name, then first name, then email", () => {
    expect(profileName({ fullName: "Ann Lee", firstName: "Ann", email: "a@b.c" })).toBe("Ann Lee");
    expect(profileName({ fullName: null, firstName: "Ann", email: "a@b.c" })).toBe("Ann");
    expect(profileName({ fullName: " ", firstName: null, email: "a@b.c" })).toBe("a@b.c");
    expect(profileName({ fullName: null, firstName: null, email: null })).toBe("Your account");
  });
});

describe("profileInitial", () => {
  it("is the upper-case first letter, or ? when blank", () => {
    expect(profileInitial("ann")).toBe("A");
    expect(profileInitial("  bo")).toBe("B");
    expect(profileInitial("")).toBe("?");
    expect(profileInitial("   ")).toBe("?");
  });
});

describe("appearance", () => {
  it("offers System, Light, Dark", () => {
    expect(APPEARANCE_OPTIONS).toEqual([
      { value: "system", label: "System" },
      { value: "light", label: "Light" },
      { value: "dark", label: "Dark" },
    ]);
    expect(appearanceLabel("dark")).toBe("Dark");
    expect(appearanceLabel("system")).toBe("System");
  });
});

describe("defaultFlockLabel", () => {
  const flocks = [{ id: "f1", name: "Backyard" }];
  it("names the default flock, else Not set", () => {
    expect(defaultFlockLabel(flocks, "f1")).toBe("Backyard");
    expect(defaultFlockLabel(flocks, "gone")).toBe("Not set");
    expect(defaultFlockLabel(flocks, null)).toBe("Not set");
    expect(defaultFlockLabel(flocks, undefined)).toBe("Not set");
  });
});

describe("appVersion", () => {
  it("is the version, else a dash", () => {
    expect(appVersion({ version: "1.4.0" })).toBe("1.4.0");
    expect(appVersion({})).toBe("–");
    expect(appVersion(null)).toBe("–");
    expect(appVersion(undefined)).toBe("–");
  });
});

describe("PRIVACY_POLICY_URL", () => {
  it("is unset until a policy page exists", () => {
    expect(PRIVACY_POLICY_URL).toBeNull();
  });
});
