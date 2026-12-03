import { Receiver } from "@upstash/qstash";
import { NextResponse } from "next/server";

/**
 * Verifies that a request was sent by Upstash QStash: the `Upstash-Signature`
 * header must be a valid signature of the raw body under the current or next
 * signing key from the server environment.
 *
 * Returns null when the request is genuine, otherwise the response to send:
 * 503 when the signing keys are not configured (fail closed), 401 when the
 * signature is missing or invalid.
 */
export async function verifyQStashRequest(request: Request): Promise<NextResponse | null> {
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY?.trim();
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY?.trim();

  if (!currentSigningKey || !nextSigningKey) {
    console.error("QStash signing keys are not configured; refusing the request.");
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const signature = request.headers.get("upstash-signature");
  if (!signature) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.text();
  const receiver = new Receiver({ currentSigningKey, nextSigningKey });

  let valid = false;
  try {
    valid = await receiver.verify({ signature, body });
  } catch {
    valid = false;
  }

  if (!valid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return null;
}
