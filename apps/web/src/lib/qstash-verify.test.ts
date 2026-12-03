import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";

const verify = mock(async ({ signature }: { signature: string; body: string; url?: string }) => {
  if (signature !== "good") throw new Error("SignatureError");
  return true;
});
const receiverConfigs: unknown[] = [];
mock.module("@upstash/qstash", () => ({
  Receiver: class {
    constructor(config: unknown) {
      receiverConfigs.push(config);
    }
    verify = verify;
  },
}));

const { verifyQStashRequest } = await import("./qstash-verify");

const CUR = "QSTASH_CURRENT_SIGNING_KEY";
const NEXT = "QSTASH_NEXT_SIGNING_KEY";
const vars = process.env;
const saved = { cur: vars[CUR], next: vars[NEXT] };

const req = (signature?: string, body = '{"x":1}') =>
  new Request("http://x/api/createSummaryNotifications", {
    method: "POST",
    body,
    headers: signature ? { "Upstash-Signature": signature } : {},
  });

beforeEach(() => {
  vars[CUR] = "sig_cur";
  vars[NEXT] = "sig_next";
  verify.mockClear();
  receiverConfigs.length = 0;
});

afterEach(() => {
  for (const [k, v] of [
    [CUR, saved.cur],
    [NEXT, saved.next],
  ] as const) {
    if (v === undefined) delete vars[k];
    else vars[k] = v;
  }
});

describe("verifyQStashRequest", () => {
  test("missing keys fail closed with 503 without verifying", async () => {
    delete vars[CUR];
    const error = spyOn(console, "error").mockImplementation(() => {});
    const res = await verifyQStashRequest(req("good"));
    error.mockRestore();
    expect(res?.status).toBe(503);
    expect(verify).not.toHaveBeenCalled();
  });

  test("missing signature is 401", async () => {
    expect((await verifyQStashRequest(req()))?.status).toBe(401);
    expect(verify).not.toHaveBeenCalled();
  });

  test("bad signature is 401", async () => {
    expect((await verifyQStashRequest(req("forged")))?.status).toBe(401);
  });

  test("a valid signature passes and the raw body is verified with both keys", async () => {
    expect(await verifyQStashRequest(req("good", '{"raw": true}'))).toBeNull();
    expect(verify.mock.calls[0]?.[0]).toEqual({
      signature: "good",
      body: '{"raw": true}',
      url: "http://x/api/createSummaryNotifications",
    });
    expect(receiverConfigs[0]).toEqual({ currentSigningKey: "sig_cur", nextSigningKey: "sig_next" });
  });
});
