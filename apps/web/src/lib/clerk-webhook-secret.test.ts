import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { getWebhookSecret } from "./clerk-webhook-secret";

const KEY = "CLERK_WEBHOOK_SECRET";
const original = process.env[KEY];

afterEach(() => {
  if (original === undefined) delete process.env[KEY];
  else process.env[KEY] = original;
});

describe("getWebhookSecret", () => {
  test("uses the configured environment variable without warning", () => {
    process.env[KEY] = "whsec_configured";
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    expect(getWebhookSecret()).toBe("whsec_configured");
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  test("falls back with a warning that does not contain the secret", () => {
    delete process.env[KEY];
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const secret = getWebhookSecret();
    expect(secret.startsWith("whsec_")).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain(secret);
    warn.mockRestore();
  });

  test("a blank variable counts as missing", () => {
    process.env[KEY] = "   ";
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    expect(getWebhookSecret()).not.toBe("   ");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
