import { describe, expect, test } from "bun:test";
import { isVerifiedEmail, verifiedEmails } from "./verified-email";

const emails = [
  { emailAddress: "Me@Example.com", verification: { status: "verified" } },
  { emailAddress: "pending@example.com", verification: { status: "unverified" } },
  { emailAddress: "none@example.com", verification: null },
];

describe("verified email", () => {
  test("only verified addresses count, normalized", () => {
    expect(verifiedEmails(emails)).toEqual(["me@example.com"]);
  });

  test("matching is case- and whitespace-insensitive", () => {
    expect(isVerifiedEmail(emails, " me@EXAMPLE.com ")).toBe(true);
  });

  test("unverified, missing verification, unknown and empty are rejected", () => {
    expect(isVerifiedEmail(emails, "pending@example.com")).toBe(false);
    expect(isVerifiedEmail(emails, "none@example.com")).toBe(false);
    expect(isVerifiedEmail(emails, "victim@example.com")).toBe(false);
    expect(isVerifiedEmail(emails, "")).toBe(false);
    expect(isVerifiedEmail(emails, null)).toBe(false);
  });
});
