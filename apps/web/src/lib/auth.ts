import { currentUser } from "@clerk/nextjs/server";
import { createId } from "@paralleldrive/cuid2";

import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "./db";
import { isVerifiedEmail } from "./verified-email";
import { user } from "./db/schema-postgres";
import { withClerkIdentityLock } from "../data/user-lock";
import { linkClerkIdentity, provisionDecision } from "../services/account-guard";

type DbUser = typeof user.$inferSelect;
type ClerkUserShape = {
  id: string;
  fullName: string | null;
  imageUrl: string;
  primaryEmailAddressId: string | null;
  primaryEmailAddress?: {
    emailAddress: string;
  } | null;
  emailAddresses: Array<{
    id: string;
    emailAddress: string;
  }>;
};

export type CurrentUsr = ClerkUserShape & Partial<DbUser>;

export { isDbBackedUser } from "./db-user";

export async function currentUsr(): Promise<CurrentUsr> {
  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect("/auth/sign-in");
  }

  const normalizedClerkUser: ClerkUserShape = {
    id: clerkUser.id,
    fullName: clerkUser.fullName,
    imageUrl: clerkUser.imageUrl,
    primaryEmailAddressId: clerkUser.primaryEmailAddressId,
    primaryEmailAddress: clerkUser.primaryEmailAddress
      ? {
          emailAddress: clerkUser.primaryEmailAddress.emailAddress,
        }
      : null,
    emailAddresses: clerkUser.emailAddresses.map((email) => ({
      id: email.id,
      emailAddress: email.emailAddress,
    })),
  };

  const primaryEmail =
    normalizedClerkUser.emailAddresses.find(
      (email) => email.id === normalizedClerkUser.primaryEmailAddressId,
    )?.emailAddress ?? null;

  // Linking this sign-in to an existing user by email is only safe when Clerk
  // has verified that the caller owns the address.
  const primaryEmailVerified = isVerifiedEmail(clerkUser.emailAddresses, primaryEmail);

  const [usr] = await db
    .select()
    .from(user)
    .where(
      sql`${user.clerkId} = ${clerkUser.id} OR ${user.secondaryClerkId} = ${clerkUser.id}`,
    );

  // Fast path, unlocked: the row is returned as is. A tombstoned one is refused by requireUserId / isAuthed.
  if (usr) {
    return { ...normalizedClerkUser, ...usr };
  }

  // Anything that would write runs under the Clerk identity lock, so a deletion and a second provisioning run
  // (another request, or the Clerk webhook) can't interleave with it.
  const provisioned = await withClerkIdentityLock(db, [clerkUser.id], async (tx): Promise<DbUser | null> => {
    const decision = await provisionDecision(tx, clerkUser.id, primaryEmail, primaryEmailVerified);
    switch (decision.kind) {
      case "existing":
        return decision.row;
      case "link":
        try {
          return await linkClerkIdentity<DbUser>(tx, decision.row.id, clerkUser.id, {
            email: primaryEmail,
            image: normalizedClerkUser.imageUrl,
            name: normalizedClerkUser.fullName,
          });
        } catch (error) {
          // The row was tombstoned since the decision: no link, the Clerk-only fallback.
          if (error instanceof TRPCError && error.code === "FORBIDDEN") return null;
          throw error;
        }
      case "insert": {
        const [createdUser] = await tx
          .insert(user)
          .values({
            id: createId(),
            clerkId: clerkUser.id,
            email: primaryEmail,
            image: normalizedClerkUser.imageUrl,
            name: normalizedClerkUser.fullName ?? primaryEmail ?? "FlockNerd User",
          })
          .onConflictDoNothing()
          .returning();
        if (createdUser) return createdUser;
        const [retriedUser] = await tx
          .select()
          .from(user)
          .where(
            sql`${user.clerkId} = ${clerkUser.id} OR ${user.secondaryClerkId} = ${clerkUser.id}`,
          )
          .limit(1);
        return retriedUser ?? null;
      }
      case "refuse":
        return null;
    }
  });

  if (!provisioned) {
    console.log(`No user found for Clerk ID: ${clerkUser.id}`);
    return normalizedClerkUser;
  }

  return { ...normalizedClerkUser, ...provisioned };
}
