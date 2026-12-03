import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { SignJWT } from "jose";
import { endpointUrl, verifyQStashRequest } from "./qstash-verify";

// Uses the real @upstash/qstash Receiver with tokens signed like QStash does.
const CUR = "QSTASH_CURRENT_SIGNING_KEY";
const NEXT = "QSTASH_NEXT_SIGNING_KEY";
const BASE = "QSTASH_RECEIVER_BASE_URL";
const vars = process.env;
const saved = { cur: vars[CUR], next: vars[NEXT], base: vars[BASE] };

const ENDPOINT = "https://app.example.com/api/createSummaryNotifications";

async function sign(key: string, url: string, body: string) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ body: createHash("sha256").update(body).digest("base64url") })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("Upstash")
    .setSubject(url)
    .setIssuedAt(now)
    .setNotBefore(now - 5)
    .setExpirationTime(now + 300)
    .sign(new TextEncoder().encode(key));
}

const req = (url: string, signature: string, body: string) =>
  new Request(url, { method: "POST", body, headers: { "Upstash-Signature": signature } });

beforeEach(() => {
  vars[CUR] = "current-key";
  vars[NEXT] = "next-key";
  delete vars[BASE];
});

afterEach(() => {
  for (const [k, v] of [
    [CUR, saved.cur],
    [NEXT, saved.next],
    [BASE, saved.base],
  ] as const) {
    if (v === undefined) delete vars[k];
    else vars[k] = v;
  }
});

describe("verifyQStashRequest with real signatures", () => {
  const body = '{"hello":"world"}';

  test("a signature for this endpoint passes (current or next key)", async () => {
    expect(await verifyQStashRequest(req(ENDPOINT, await sign("current-key", ENDPOINT, body), body))).toBeNull();
    expect(await verifyQStashRequest(req(ENDPOINT, await sign("next-key", ENDPOINT, body), body))).toBeNull();
  });

  test("a signature issued for another destination is 401", async () => {
    const other = await sign("current-key", "https://evil.example.com/hook", body);
    expect((await verifyQStashRequest(req(ENDPOINT, other, body)))?.status).toBe(401);
  });

  test("a tampered body is 401", async () => {
    const signature = await sign("current-key", ENDPOINT, body);
    expect((await verifyQStashRequest(req(ENDPOINT, signature, '{"hello":"evil"}')))?.status).toBe(401);
  });

  test("a signature from the wrong key is 401", async () => {
    const signature = await sign("someone-else", ENDPOINT, body);
    expect((await verifyQStashRequest(req(ENDPOINT, signature, body)))?.status).toBe(401);
  });

  test("a configured base URL pins the origin behind a proxy", async () => {
    vars[BASE] = "https://app.example.com";
    const internal = "http://internal:3000/api/createSummaryNotifications";
    expect(endpointUrl(new Request(internal))).toBe(ENDPOINT);
    expect(await verifyQStashRequest(req(internal, await sign("current-key", ENDPOINT, body), body))).toBeNull();
  });
});
