import { describe, expect, mock, test } from "bun:test";
import crypto from "node:crypto";
import {
  APPLE_CLIENT_ID,
  AppleRevokeError,
  appleClientSecret,
  appleCredentials,
  createAppleRevoker,
  verifyAppleIdToken,
} from "./apple-revoke";

const now = new Date("2026-12-03T12:00:00.000Z");
const nowSec = Math.floor(now.getTime() / 1000);

const ec = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const ecPem = ec.privateKey.export({ format: "pem", type: "pkcs8" }).toString();

const creds = { teamId: "TEAM123", keyId: "KEY456", privateKey: ecPem, clientId: APPLE_CLIENT_ID } as const;

const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherRsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...rsa.publicKey.export({ format: "jwk" }), kid: "apple-kid", alg: "RS256", use: "sig" };
const jwks = { keys: [jwk as JsonWebKey] };

const b64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");
const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;

function idToken(claims: Record<string, unknown>, opts: { key?: crypto.KeyObject; kid?: string } = {}) {
  const header = b64url(JSON.stringify({ alg: "RS256", kid: opts.kid ?? "apple-kid" }));
  const payload = b64url(
    JSON.stringify({
      iss: "https://appleid.apple.com",
      aud: APPLE_CLIENT_ID,
      exp: nowSec + 600,
      iat: nowSec,
      sub: "apple-A",
      ...claims,
    }),
  );
  const signature = crypto.sign("sha256", Buffer.from(`${header}.${payload}`), opts.key ?? rsa.privateKey);
  return `${header}.${payload}.${b64url(signature)}`;
}

async function kindOf(run: () => unknown): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(AppleRevokeError);
    return (error as AppleRevokeError).kind;
  }
}

describe("appleCredentials", () => {
  const full = { APPLE_TEAM_ID: "T", APPLE_KEY_ID: "K", APPLE_PRIVATE_KEY: "-----BEGIN-----\\nabc\\n-----END-----" };

  test("null when any value is missing or blank", () => {
    expect(appleCredentials({})).toBeNull();
    expect(appleCredentials({ ...full, APPLE_TEAM_ID: "" })).toBeNull();
    expect(appleCredentials({ ...full, APPLE_KEY_ID: "  " })).toBeNull();
    expect(appleCredentials({ ...full, APPLE_PRIVATE_KEY: undefined })).toBeNull();
  });

  test("escaped newlines in the key become real ones; the client id is the app's", () => {
    expect(appleCredentials(full)).toEqual({
      teamId: "T",
      keyId: "K",
      privateKey: "-----BEGIN-----\nabc\n-----END-----",
      clientId: "com.flocknerd.app",
    });
  });
});

describe("appleClientSecret", () => {
  test("an ES256 JWT for the team, key and client, valid for 300 s", () => {
    const jwt = appleClientSecret(creds, now);
    const parts = jwt.split(".");
    expect(parts).toHaveLength(3);
    for (const part of parts) expect(part).toMatch(/^[A-Za-z0-9_-]+$/);
    const [header, claims] = [decode(parts[0]!), decode(parts[1]!)];
    expect(header).toEqual({ alg: "ES256", kid: "KEY456" });
    expect(claims.iss).toBe("TEAM123");
    expect(claims.aud).toBe("https://appleid.apple.com");
    expect(claims.sub).toBe("com.flocknerd.app");
    expect(claims.iat).toBe(nowSec);
    expect((claims.exp as number) - (claims.iat as number)).toBe(300);
    const ok = crypto.verify(
      "sha256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      { key: ec.publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(parts[2]!, "base64url"),
    );
    expect(ok).toBe(true);
  });
});

describe("verifyAppleIdToken", () => {
  test("a valid token gives its subject", () => {
    expect(verifyAppleIdToken(idToken({}), jwks, now, APPLE_CLIENT_ID)).toEqual({ sub: "apple-A" });
  });

  test("a wrong audience, issuer, an expired token, a bad signature or an unknown key fail as identity", async () => {
    const bad = [
      idToken({ aud: "com.someone.else" }),
      idToken({ iss: "https://evil.example" }),
      idToken({ exp: nowSec - 1 }),
      idToken({}, { key: otherRsa.privateKey }),
      idToken({}, { kid: "unknown" }),
      idToken({ sub: "" }),
      "not-a-jwt",
    ];
    for (const token of bad) {
      expect(await kindOf(() => verifyAppleIdToken(token, jwks, now, APPLE_CLIENT_ID))).toBe("identity");
    }
  });
});

type Reply = { status: number; body: unknown };

/** A recording fetch: answers each Apple endpoint with the next queued reply. */
function fakeFetch(replies: { token?: Reply; keys?: Reply; revoke?: Reply }) {
  const calls: { url: string; method: string; form: Record<string, string>; signal: unknown }[] = [];
  const fetch = mock(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const form = init?.body ? Object.fromEntries(new URLSearchParams(String(init.body))) : {};
    calls.push({ url, method: init?.method ?? "GET", form, signal: init?.signal });
    const reply = url.endsWith("/auth/token")
      ? replies.token
      : url.endsWith("/auth/keys")
        ? replies.keys
        : url.endsWith("/auth/revoke")
          ? replies.revoke
          : undefined;
    if (!reply) throw new Error(`unexpected ${url}`);
    return new Response(reply.body === undefined ? "" : JSON.stringify(reply.body), { status: reply.status });
  });
  return { fetch, calls };
}

const tokenOk = (sub = "apple-A"): Reply => ({
  status: 200,
  body: { access_token: "at", refresh_token: "rt-1", id_token: idToken({ sub }), token_type: "Bearer" },
});
const keysOk: Reply = { status: 200, body: jwks };
const revokeOk: Reply = { status: 200, body: undefined };

function revokerWith(f: ReturnType<typeof fakeFetch>, withCreds = true) {
  const warn = mock((_event: string) => {});
  const revoker = createAppleRevoker({
    fetch: f.fetch as unknown as typeof fetch,
    creds: withCreds ? creds : null,
    now: () => now,
    warn,
  });
  return { revoker, warn };
}

describe("createAppleRevoker", () => {
  test("exchanges the code, checks the identity, then revokes the refresh token", async () => {
    const f = fakeFetch({ token: tokenOk(), keys: keysOk, revoke: revokeOk });
    const { revoker } = revokerWith(f);
    expect(await revoker.revokeCode("code-1", ["apple-A"])).toBe("revoked");
    expect(f.calls.map((c) => c.url)).toEqual([
      "https://appleid.apple.com/auth/token",
      "https://appleid.apple.com/auth/keys",
      "https://appleid.apple.com/auth/revoke",
    ]);
    const [token, , revoke] = f.calls;
    expect(token!.method).toBe("POST");
    expect(token!.form).toMatchObject({
      client_id: "com.flocknerd.app",
      code: "code-1",
      grant_type: "authorization_code",
    });
    expect(token!.form.client_secret!.split(".")).toHaveLength(3);
    expect(revoke!.method).toBe("POST");
    expect(revoke!.form).toMatchObject({
      client_id: "com.flocknerd.app",
      token: "rt-1",
      token_type_hint: "refresh_token",
    });
    expect(revoke!.form.client_secret!.split(".")).toHaveLength(3);
  });

  test("every Apple request carries a timeout signal", async () => {
    const f = fakeFetch({ token: tokenOk(), keys: keysOk, revoke: revokeOk });
    await revokerWith(f).revoker.revokeCode("code-1", ["apple-A"]);
    expect(f.calls).toHaveLength(3);
    for (const call of f.calls) expect(call.signal).toBeInstanceOf(AbortSignal);
  });

  test("a token 400 invalid_grant fails as exchange, and nothing is revoked", async () => {
    const f = fakeFetch({ token: { status: 400, body: { error: "invalid_grant" } }, keys: keysOk, revoke: revokeOk });
    const { revoker } = revokerWith(f);
    let caught: unknown;
    await revoker.revokeCode("code-1", ["apple-A"]).catch((e: unknown) => (caught = e));
    expect(caught).toBeInstanceOf(AppleRevokeError);
    expect(caught).toMatchObject({ kind: "exchange", status: 400, error: "invalid_grant" });
    expect(f.calls.some((c) => c.url.endsWith("/auth/revoke"))).toBe(false);
  });

  test("a token 200 without a refresh token fails as exchange", async () => {
    const f = fakeFetch({ token: { status: 200, body: { id_token: idToken({}) } }, keys: keysOk, revoke: revokeOk });
    expect(await kindOf(() => revokerWith(f).revoker.revokeCode("c", ["apple-A"]))).toBe("exchange");
  });

  test("a network failure on the exchange fails as exchange", async () => {
    const fetch = mock(async () => {
      throw new Error("offline");
    });
    const revoker = createAppleRevoker({ fetch: fetch as never, creds, now: () => now, warn: () => {} });
    expect(await kindOf(() => revoker.revokeCode("c", ["apple-A"]))).toBe("exchange");
  });

  test("a revoke 500 fails as revoke", async () => {
    const f = fakeFetch({ token: tokenOk(), keys: keysOk, revoke: { status: 500, body: { error: "server" } } });
    expect(await kindOf(() => revokerWith(f).revoker.revokeCode("c", ["apple-A"]))).toBe("revoke");
  });

  test("two Apple identities: a code for the other Apple ID is a mismatch and nothing is revoked", async () => {
    const f = fakeFetch({ token: tokenOk("apple-B"), keys: keysOk, revoke: revokeOk });
    expect(await kindOf(() => revokerWith(f).revoker.revokeCode("c", ["apple-A"]))).toBe("mismatch");
    expect(f.calls.some((c) => c.url.endsWith("/auth/revoke"))).toBe(false);

    const g = fakeFetch({ token: tokenOk("apple-A"), keys: keysOk, revoke: revokeOk });
    expect(await revokerWith(g).revoker.revokeCode("c", ["apple-A"])).toBe("revoked");
  });

  test("an id_token that doesn't verify fails as identity, and nothing is revoked", async () => {
    const tokens = [
      idToken({ aud: "com.other" }),
      idToken({ iss: "https://other" }),
      idToken({ exp: nowSec - 5 }),
      idToken({}, { key: otherRsa.privateKey }),
    ];
    for (const id_token of tokens) {
      const f = fakeFetch({
        token: { status: 200, body: { refresh_token: "rt-1", id_token } },
        keys: keysOk,
        revoke: revokeOk,
      });
      expect(await kindOf(() => revokerWith(f).revoker.revokeCode("c", ["apple-A"]))).toBe("identity");
      expect(f.calls.some((c) => c.url.endsWith("/auth/revoke"))).toBe(false);
    }
  });

  test("no credentials: unconfigured, a warning, and no fetch", async () => {
    const f = fakeFetch({});
    const { revoker, warn } = revokerWith(f, false);
    expect(await revoker.revokeCode("c", ["apple-A"])).toBe("unconfigured");
    expect(warn).toHaveBeenCalledWith("apple_revoke_unconfigured");
    expect(f.fetch).not.toHaveBeenCalled();
  });

  test("a key that can't sign: unconfigured, a warning, and no fetch (not an Apple failure)", async () => {
    const f = fakeFetch({ token: tokenOk(), keys: keysOk, revoke: revokeOk });
    const warn = mock((_event: string) => {});
    const revoker = createAppleRevoker({
      fetch: f.fetch as unknown as typeof fetch,
      creds: { ...creds, privateKey: "-----BEGIN PRIVATE KEY-----\nnot a key\n-----END PRIVATE KEY-----" },
      now: () => now,
      warn,
    });
    expect(await revoker.revokeCode("c", ["apple-A"])).toBe("unconfigured");
    expect(warn).toHaveBeenCalledWith("apple_revoke_unconfigured");
    expect(f.fetch).not.toHaveBeenCalled();
  });
});
