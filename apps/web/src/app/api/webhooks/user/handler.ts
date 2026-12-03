import type { IncomingHttpHeaders } from "http";
import { NextResponse } from "next/server";
import type { WebhookRequiredHeaders } from "svix";
import { db as rootDb } from "@lib/db";
import { user as Users } from "@lib/db/schema-postgres";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  withClerkIdentityLock,
  withUserWriteLock,
} from "../../../../data/user-lock";
import {
  linkClerkIdentity,
  provisionDecision,
  type ProvisionDecision,
  type ProvisionDeps,
} from "../../../../services/account-guard";

type DbUser = typeof Users.$inferSelect;

/** What the Clerk user webhook runs against; `route.ts` wires the real ones, tests inject their own. */
export type UserWebhookDeps = {
  /** The request headers (Next's `headers()`). */
  headers: () => Promise<Headers>;
  /** A Svix verifier for the configured signing secret. */
  createVerifier: () => {
    verify(
      payload: string,
      headers: IncomingHttpHeaders & WebhookRequiredHeaders,
    ): unknown;
  };
  db: typeof rootDb;
  /** Overrides `provisionDecision`'s lookups (tests: a fake Clerk). */
  provisionDeps?: ProvisionDeps<DbUser>;
  /** Test hook: runs inside the Clerk identity lock right after the decision, before any write. */
  afterDecision?: (kind: ProvisionDecision["kind"]) => Promise<void>;
};

/** The Clerk `user.*` webhook handler over its dependencies. */
export function createUserWebhookHandler(deps: UserWebhookDeps) {
  return async function handler(request: Request) {
    const payload = await request.json();

    // Next.js 15 updated headers() to be async
    const headersList = await deps.headers();
    const heads = {
      "svix-id": headersList.get("svix-id"),
      "svix-timestamp": headersList.get("svix-timestamp"),
      "svix-signature": headersList.get("svix-signature"),
    };
    const wh = deps.createVerifier();
    let evt: Event | null = null;

    try {
      evt = wh.verify(
        JSON.stringify(payload),
        heads as IncomingHttpHeaders & WebhookRequiredHeaders,
      ) as Event;
    } catch (err) {
      console.error((err as Error).message);
      return NextResponse.json({}, { status: 400 });
    }

    const eventType: EventType = evt.type;
    if (eventType === "user.created" || eventType === "user.updated") {
      const { id, ...attributes } = evt.data;

      const clerkId = id as string;
      const name = `${attributes.first_name} ${attributes.last_name}`;
      const primaryEmailEntry = (attributes.email_addresses as any).find(
        (e: any) => e.id == attributes.primary_email_address_id,
      );
      const email = primaryEmailEntry?.email_address as string;
      // Only a verified address may attach this Clerk account to an existing user.
      const emailVerified =
        primaryEmailEntry?.verification?.status === "verified";
      const image = attributes.image_url as string;

      // Everything runs under the Clerk identity lock, through the same decision sign-in uses: a deletion and a
      // sign-in can't interleave with it, and a tombstoned account is never recreated or relinked. Anything refused
      // or skipped still answers 200, so Clerk doesn't retry it.
      await withClerkIdentityLock(deps.db, [clerkId], async (tx) => {
        const decision = await provisionDecision(
          tx,
          clerkId,
          email ?? null,
          emailVerified,
          deps.provisionDeps,
        );
        await deps.afterDecision?.(decision.kind);
        switch (decision.kind) {
          case "existing": {
            // user.created for a row that already holds this Clerk id writes nothing, as before; user.updated
            // refreshes the profile of the row that holds it (never a row matched only by email).
            const row = decision.row;
            if (eventType !== "user.updated") return;
            if (row.clerkId !== clerkId && row.secondaryClerkId !== clerkId)
              return;
            await withUserWriteLock(
              tx,
              row.id,
              (lockedTx) =>
                lockedTx
                  .update(Users)
                  .set({ name, email, image })
                  .where(eq(Users.id, row.id)),
              { ifTombstoned: "skip" },
            );
            return;
          }
          case "link":
            try {
              await linkClerkIdentity(tx, decision.row.id, clerkId, {
                email: email ?? null,
                image,
                name,
              });
            } catch (error) {
              // Tombstoned since the decision: skip.
              if (!(error instanceof TRPCError && error.code === "FORBIDDEN"))
                throw error;
            }
            return;
          case "insert":
            await tx
              .insert(Users)
              .values({ id: createId(), clerkId, name, email, image });
            return;
          case "refuse":
            // A tombstoned account, an unverified email matching another user, or a Clerk user deleted meanwhile.
            console.warn(
              `${eventType}: provisioning refused for ${clerkId}; nothing written`,
            );
            return;
        }
      });
    }

    return NextResponse.json({}, { status: 200 });
  };
}

type EventType = "user.created" | "user.updated" | "*";

type Event = {
  data: Record<string, string | number>;
  object: "event";
  type: EventType;
};
