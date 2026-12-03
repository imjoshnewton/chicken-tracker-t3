import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@lib/db";
import { user } from "@lib/db/schema-postgres";
import { isVerifiedEmail } from "@lib/verified-email";
import { and, eq, ne, or } from "drizzle-orm";
import { NextResponse } from "next/server";

/**
 * Links a second Clerk account to a FlockNerd user (see LINKING_CLERK_ACCOUNTS.md).
 *
 * - `{ email }`: attach the caller's Clerk id as the secondary id of the user
 *   with that email. The email must be one of the caller's VERIFIED Clerk
 *   addresses, otherwise 403 — an unverified or someone else's email must
 *   never grant access to that account.
 * - `{ secondaryClerkId }`: attach another Clerk id to the caller's own user
 *   (found by the caller's primary Clerk id, or by `email` under the same
 *   rule). A Clerk id already linked to a different user is refused (409).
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
    const secondaryClerkId =
      typeof body.secondaryClerkId === "string" ? body.secondaryClerkId.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (!secondaryClerkId && !email) {
      return NextResponse.json(
        { error: "Missing secondaryClerkId or email" },
        { status: 400 },
      );
    }

    let users;

    if (email) {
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
      users = await db.select().from(user).where(eq(user.email, email));
    } else {
      users = await db.select().from(user).where(eq(user.clerkId, userId));
    }

    const userToUpdate = users[0];
    if (!userToUpdate) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const idToLink = secondaryClerkId || userId;

    if (userToUpdate.clerkId === idToLink || userToUpdate.secondaryClerkId === idToLink) {
      return NextResponse.json({ success: true, message: "Accounts already linked" });
    }

    // A Clerk id can belong to only one FlockNerd user.
    const [otherOwner] = await db
      .select({ id: user.id })
      .from(user)
      .where(
        and(
          ne(user.id, userToUpdate.id),
          or(eq(user.clerkId, idToLink), eq(user.secondaryClerkId, idToLink)),
        ),
      )
      .limit(1);
    if (otherOwner) {
      return NextResponse.json(
        { error: "That account is already linked to another user" },
        { status: 409 },
      );
    }

    await db
      .update(user)
      .set({ secondaryClerkId: idToLink })
      .where(eq(user.id, userToUpdate.id));

    return NextResponse.json({
      success: true,
      message: secondaryClerkId
        ? "Accounts linked successfully"
        : "Current user's Clerk ID added as secondary ID",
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
