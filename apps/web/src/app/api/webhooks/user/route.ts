import { headers } from "next/headers";
import { Webhook } from "svix";
import { db } from "@lib/db";
import { getWebhookSecret } from "@lib/clerk-webhook-secret";
import { createUserWebhookHandler } from "./handler";

const handler = createUserWebhookHandler({
  headers,
  createVerifier: () => new Webhook(getWebhookSecret()),
  db,
});

export const GET = handler;
export const POST = handler;
export const PUT = handler;
