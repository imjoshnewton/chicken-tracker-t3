import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@lib/db";
import { user } from "@lib/db/schema-postgres";
import type { DBOrTx } from "@lib/db/types";
import { isVerifiedEmail } from "@lib/verified-email";
import { ACCOUNT_DELETION_PENDING } from "@flocknerd/shared";
import { TRPCError } from "@trpc/server";
import { and, eq, ne, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withClerkIdentityLock, withUserWriteLock } from "../../../data/user-lock";

/**
 * Links the caller's Clerk account to an existing FlockNerd user (see
 * LINKING_CLERK_ACCOUNTS.md), e.g. a dev Clerk account to the production row.
 *
 * Body: `{ email }`. The email must be one of the caller's VERIFIED Clerk
 * addresses (403 otherwise). The only Clerk id ever written is the caller's
 * own session id, as the row's secondaryClerkId. A client-supplied Clerk id is
 * refused (403): nobody can attach an identity they haven't signed in as.
 * To link a second account, sign in as that account and call this endpoint.
 */
export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      secondaryClerkId?: unknown;
      email?: unknown;
    };
    const requestedClerkId =
      typeof body.secondaryClerkId === "string" ? body.secondaryClerkId.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (requestedClerkId && requestedClerkId !== userId) {
      return NextResponse.json(
        {
          error:
            "Linking another Clerk id is not allowed. Sign in with that account and link it by your verified email.",
        },
        { status: 403 },
      );
    }

    if (!email) {
      return NextResponse.json({ error: "Missing email" }, { status: 400 });
    }

    const clerkUser = await currentUser();
    if (!clerkUser || clerkUser.id !== userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isVerifiedEmail(clerkUser.emailAddresses, email)) {
      return NextResponse.json(
        { error: "Email must be one of your verified email addresses" },
        { status: 403 },
      );
    }

    const [userToUpdate] = await db.select().from(user).where(eq(user.email, email));
    if (!userToUpdate) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (userToUpdate.clerkId === userId || userToUpdate.secondaryClerkId === userId) {
      return NextResponse.json({ success: true, message: "Accounts already linked" });
    }

    // The session's Clerk id can belong to only one FlockNerd user.
    const linkedElsewhere = async (dbOrTx: DBOrTx) => {
      const [otherOwner] = await dbOrTx
        .select({ id: user.id })
        .from(user)
        .where(
          and(
            ne(user.id, userToUpdate.id),
            or(eq(user.clerkId, userId), eq(user.secondaryClerkId, userId)),
          ),
        )
        .limit(1);
      return Boolean(otherOwner);
    };
    const alreadyLinked = () =>
      NextResponse.json({ error: "This account is already linked to another user" }, { status: 409 });
    if (await linkedElsewhere(db)) {
      return alreadyLinked();
    }

    // Under the caller's Clerk identity lock and the row's user lock: a deletion (or another link) can't interleave,
    // and a tombstoned row is refused.
    let linked: boolean;
    try {
      linked = await withClerkIdentityLock(db, [userId], (tx) =>
        withUserWriteLock(tx, userToUpdate.id, async (lockedTx) => {
          if (await linkedElsewhere(lockedTx)) return false;
          await lockedTx
            .update(user)
            .set({ secondaryClerkId: userId })
            .where(eq(user.id, userToUpdate.id));
          return true;
        }),
      );
    } catch (error) {
      if (error instanceof TRPCError && error.code === "FORBIDDEN") {
        return NextResponse.json({ error: ACCOUNT_DELETION_PENDING }, { status: 403 });
      }
      throw error;
    }
    if (!linked) {
      return alreadyLinked();
    }

    return NextResponse.json({
      success: true,
      message: "Current user's Clerk ID added as secondary ID",
    });
  } catch (error) {
    console.error("Error linking accounts:", error);
    return NextResponse.json({ error: "Failed to link accounts" }, { status: 500 });
  }
}

// GET handler to check linked accounts
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const users = await db.select().from(user).where(eq(user.clerkId, userId));

    if (users.length === 0) {
      const secondaryUsers = await db
        .select()
        .from(user)
        .where(eq(user.secondaryClerkId, userId));

      if (secondaryUsers.length === 0) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }

      return NextResponse.json({
        user: {
          ...secondaryUsers[0],
          isSecondary: true,
        },
      });
    }

    return NextResponse.json({
      user: {
        ...users[0],
        isSecondary: false,
      },
    });
  } catch (error) {
    console.error("Error checking linked accounts:", error);
    return NextResponse.json(
      { error: "Failed to check linked accounts" },
      { status: 500 },
    );
  }
}
