import { verifyQStashRequest } from "@lib/qstash-verify";
import { NextRequest, NextResponse } from "next/server";
import { runAccountFinisher } from "../../../services/account-finisher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called by a QStash schedule. The route is public in middleware, so only a request signed by QStash runs the
// finisher (503 until the signing keys are configured, 401 for anything unsigned or forged).
export async function POST(req: NextRequest) {
  const rejected = await verifyQStashRequest(req);
  if (rejected) {
    return rejected;
  }
  const counts = await runAccountFinisher();
  return NextResponse.json(counts, { status: 200 });
}
