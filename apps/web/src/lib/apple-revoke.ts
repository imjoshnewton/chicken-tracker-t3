/**
 * Sign in with Apple token revocation (App Store guideline 5.1.1(v)): the app sends a fresh authorization code
 * from the native Apple sheet; the server exchanges it, checks the returned identity is one linked to the
 * account, and revokes the refresh token. Server only: the signing key never leaves it.
 */
import crypto from "node:crypto";

/** The iOS app's bundle id: the client id its authorization codes are issued to. */
export const APPLE_CLIENT_ID = "com.flocknerd.app";

const APPLE_ISSUER = "https://appleid.apple.com";
const TOKEN_URL = "https://appleid.apple.com/auth/token";
const KEYS_URL = "https://appleid.apple.com/auth/keys";
const REVOKE_URL = "https://appleid.apple.com/auth/revoke";

/** How long any one Apple request may take before it counts as failed (retryable). */
const REQUEST_TIMEOUT_MS = 10_000;

/** How long a client secret is valid, in seconds. */
const CLIENT_SECRET_TTL = 300;

export type AppleCredentials = {
  teamId: string;
  keyId: string;
  privateKey: string;
  clientId: typeof APPLE_CLIENT_ID;
};

export type AppleRevokeErrorKind = "exchange" | "identity" | "mismatch" | "revoke";

/** Why revocation stopped. Nothing was revoked unless the kind is `"revoke"` (and then not either). */
export class AppleRevokeError extends Error {
  constructor(
    readonly kind: AppleRevokeErrorKind,
    readonly status?: number,
    readonly error?: string,
  ) {
    super(`Apple revocation failed: ${kind}${status !== undefined ? ` (${status}${error ? ` ${error}` : ""})` : ""}`);
    this.name = "AppleRevokeError";
  }
}

const present = (value: string | undefined): value is string => typeof value === "string" && value.trim() !== "";

/** The Sign in with Apple key from an environment, or null when any part is missing or blank. */
export function appleCredentials(source: Record<string, string | undefined>): AppleCredentials | null {
  const teamId = source.APPLE_TEAM_ID;
  const keyId = source.APPLE_KEY_ID;
  const privateKey = source.APPLE_PRIVATE_KEY;
  if (!present(teamId) || !present(keyId) || !present(privateKey)) return null;
  return { teamId, keyId, privateKey: privateKey.replace(/\\n/g, "\n"), clientId: APPLE_CLIENT_ID };
}

const b64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");

/** The ES256 client secret Apple's token and revoke endpoints take, valid for five minutes from `now`. */
export function appleClientSecret(creds: AppleCredentials, now: Date): string {
  const iat = Math.floor(now.getTime() / 1000);
  const header = b64url(JSON.stringify({ alg: "ES256", kid: creds.keyId }));
  const claims = b64url(
    JSON.stringify({ iss: creds.teamId, iat, exp: iat + CLIENT_SECRET_TTL, aud: APPLE_ISSUER, sub: creds.clientId }),
  );
  const signature = crypto.sign("sha256", Buffer.from(`${header}.${claims}`), {
    key: creds.privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `${header}.${claims}.${b64url(signature)}`;
}

function decodePart(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  if (!value || typeof value !== "object") throw new Error("not an object");
  return value as Record<string, unknown>;
}

/**
 * Verifies an Apple id_token against Apple's key set: RS256 by the key named in its header, issued by Apple
 * for `clientId`, not expired at `now`. Any failure throws `AppleRevokeError("identity")`.
 */
export function verifyAppleIdToken(
  idToken: string,
  jwks: { keys: JsonWebKey[] },
  now: Date,
  clientId: string,
): { sub: string } {
  try {
    const parts = idToken.split(".");
    if (parts.length !== 3) throw new Error("malformed");
    const [headerPart, payloadPart, signaturePart] = parts as [string, string, string];
    const header = decodePart(headerPart);
    if (header.alg !== "RS256") throw new Error("alg");
    const jwk = jwks.keys.find((k) => (k as { kid?: unknown }).kid === header.kid);
    if (!jwk) throw new Error("kid");
    const key = crypto.createPublicKey({ key: jwk as crypto.JsonWebKeyInput["key"], format: "jwk" });
    const ok = crypto.verify(
      "sha256",
      Buffer.from(`${headerPart}.${payloadPart}`),
      key,
      Buffer.from(signaturePart, "base64url"),
    );
    if (!ok) throw new Error("signature");
    const claims = decodePart(payloadPart);
    if (claims.iss !== APPLE_ISSUER) throw new Error("iss");
    const aud = claims.aud;
    if (!(aud === clientId || (Array.isArray(aud) && aud.includes(clientId)))) throw new Error("aud");
    if (typeof claims.exp !== "number" || claims.exp * 1000 <= now.getTime()) throw new Error("exp");
    if (typeof claims.sub !== "string" || claims.sub === "") throw new Error("sub");
    return { sub: claims.sub };
  } catch (error) {
    if (error instanceof AppleRevokeError) throw error;
    throw new AppleRevokeError("identity");
  }
}

export type AppleRevokerDeps = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  creds: AppleCredentials | null;
  now(): Date;
  warn(event: string): void;
};

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: "POST",
  signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
});

export function createAppleRevoker(deps: AppleRevokerDeps) {
  return {
    /**
     * Exchanges a native authorization code, requires the identity it belongs to to be one of `expectedSubs`,
     * and revokes its refresh token. `"unconfigured"` (and no request at all) when the server has no Apple key
     * or the key can't sign: a configuration fault, not an Apple outage, so it mustn't block deletion.
     */
    async revokeCode(code: string, expectedSubs: string[]): Promise<"revoked" | "unconfigured"> {
      const { creds } = deps;
      if (!creds) {
        deps.warn("apple_revoke_unconfigured");
        return "unconfigured";
      }

      // Signed before any request, so a bad key is told apart from Apple failing. One secret (valid for
      // five minutes) serves both the exchange and the revocation.
      let clientSecret: string;
      try {
        clientSecret = appleClientSecret(creds, deps.now());
      } catch {
        deps.warn("apple_revoke_unconfigured");
        return "unconfigured";
      }

      let tokenResponse: Response;
      try {
        tokenResponse = await deps.fetch(
          TOKEN_URL,
          form({
            client_id: creds.clientId,
            client_secret: clientSecret,
            code,
            grant_type: "authorization_code",
          }),
        );
      } catch {
        throw new AppleRevokeError("exchange");
      }
      const tokens = await readJson(tokenResponse);
      const refreshToken = tokens.refresh_token;
      if (tokenResponse.status !== 200 || typeof refreshToken !== "string" || refreshToken === "") {
        throw new AppleRevokeError(
          "exchange",
          tokenResponse.status,
          typeof tokens.error === "string" ? tokens.error : undefined,
        );
      }

      if (typeof tokens.id_token !== "string") throw new AppleRevokeError("identity");
      let jwks: { keys: JsonWebKey[] };
      try {
        const keysResponse = await deps.fetch(KEYS_URL, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        const body = await readJson(keysResponse);
        if (keysResponse.status !== 200 || !Array.isArray(body.keys)) throw new Error("keys");
        jwks = { keys: body.keys as JsonWebKey[] };
      } catch {
        throw new AppleRevokeError("identity");
      }
      const { sub } = verifyAppleIdToken(tokens.id_token, jwks, deps.now(), creds.clientId);
      if (!expectedSubs.includes(sub)) throw new AppleRevokeError("mismatch");

      let revokeResponse: Response;
      try {
        revokeResponse = await deps.fetch(
          REVOKE_URL,
          form({
            client_id: creds.clientId,
            client_secret: clientSecret,
            token: refreshToken,
            token_type_hint: "refresh_token",
          }),
        );
      } catch {
        throw new AppleRevokeError("revoke");
      }
      if (revokeResponse.status !== 200) {
        const body = await readJson(revokeResponse);
        throw new AppleRevokeError(
          "revoke",
          revokeResponse.status,
          typeof body.error === "string" ? body.error : undefined,
        );
      }
      return "revoked";
    },
  };
}

export type AppleRevoker = ReturnType<typeof createAppleRevoker>;

export const appleRevoker = createAppleRevoker({
  fetch: (input, init) => fetch(input, init),
  creds: appleCredentials(process.env),
  now: () => new Date(),
  warn: (event) => console.warn(event),
});
