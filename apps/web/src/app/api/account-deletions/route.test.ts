import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";

// The real verifyQStashRequest runs; only the Upstash Receiver is faked: "good" is the one valid signature.
const verify = mock(async ({ signature }: { signature: string }) => {
  if (signature !== "good") throw new Error("SignatureError");
  return true;
});
mock.module("@upstash/qstash", () => ({
  Receiver: class {
    verify = verify;
  },
}));

const runAccountFinisher = mock(async () => ({ finished: 2, failed: 1, swept: 3 }));
mock.module("../../../services/account-finisher", () => ({ runAccountFinisher }));

const route = await import("./route");

const CUR = "QSTASH_CURRENT_SIGNING_KEY";
const NEXT = "QSTASH_NEXT_SIGNING_KEY";
const vars = process.env;
const saved = { cur: vars[CUR], next: vars[NEXT] };

const req = (signature?: string) =>
  new NextRequest("https://flocknerd.com/api/account-deletions", {
    method: "POST",
    body: "",
    headers: signature ? { "Upstash-Signature": signature } : {},
  });

beforeEach(() => {
  vars[CUR] = "sig_cur";
  vars[NEXT] = "sig_next";
  verify.mockClear();
  runAccountFinisher.mockClear();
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

describe("POST /api/account-deletions", () => {
  test("an unsigned request is 401 and the finisher never runs", async () => {
    const res = await route.POST(req());
    expect(res.status).toBe(401);
    expect(runAccountFinisher).not.toHaveBeenCalled();
  });

  test("a bad signature is 401 and the finisher never runs", async () => {
    const res = await route.POST(req("forged"));
    expect(res.status).toBe(401);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(runAccountFinisher).not.toHaveBeenCalled();
  });

  test("missing signing keys fail closed with 503", async () => {
    delete vars[NEXT];
    const error = spyOn(console, "error").mockImplementation(() => {});
    const res = await route.POST(req("good"));
    error.mockRestore();
    expect(res.status).toBe(503);
    expect(runAccountFinisher).not.toHaveBeenCalled();
  });

  test("a signed request runs the finisher once and answers its counts", async () => {
    const res = await route.POST(req("good"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ finished: 2, failed: 1, swept: 3 });
    expect(runAccountFinisher).toHaveBeenCalledTimes(1);
  });

  test("runs on node, never cached, with a 60 s limit", () => {
    expect(route.runtime).toBe("nodejs");
    expect(route.dynamic).toBe("force-dynamic");
    expect(route.maxDuration).toBe(60);
  });
});
