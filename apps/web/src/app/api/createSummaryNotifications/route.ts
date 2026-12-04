import { db } from "@lib/db";
import { flock, notification } from "@lib/db/schema-postgres";
import { createId } from "@paralleldrive/cuid2";
import { verifyQStashRequest } from "@lib/qstash-verify";
import { subMonths } from "date-fns";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { describeError } from "@lib/describe-error";
import { withUserWriteLock } from "../../../data/user-lock";

// One short transaction per user; the default limit is too tight once there are many users.
export const maxDuration = 60;

async function handler(_req: NextRequest) {
  const today = new Date();
  const monthNum = subMonths(today, 1).getMonth() + 1;
  const monthString = monthNum < 10 ? `0${monthNum}` : monthNum.toString();
  const monthName = subMonths(today, 1).toLocaleString("default", {
    month: "long",
  });
  const year = subMonths(today, 1).getFullYear();
  const yearString = year.toString();

  console.log("Month Number: ", monthNum);
  console.log("Month String: ", monthString);
  console.log("Year: ", year);
  console.log("Year String: ", yearString);

  // The listing only finds the users; each user's flocks are re-read under their write lock, so a user whose
  // account is being deleted gets nothing and a flock deleted meanwhile is skipped.
  const listed = await db
    .select({ id: flock.id, userId: flock.userId })
    .from(flock)
    .where(eq(flock.deleted, false));
  const userIds = [...new Set(listed.map((row) => row.userId))];

  let inserted = 0;
  let failed = 0;
  for (const userId of userIds) {
    try {
      const result = await withUserWriteLock(
        db,
        userId,
        async (tx) => {
          const flocks = await tx
            .select({ id: flock.id })
            .from(flock)
            .where(and(eq(flock.userId, userId), eq(flock.deleted, false)));
          if (flocks.length === 0) return 0;
          await tx.insert(notification).values(
            flocks.map((row) => ({
              id: createId(),
              title: `Your ${monthName} summary is ready!`,
              message: `Check out your flock stats for ${monthName}.`,
              link: `/app/flocks/${row.id}/summary?month=${monthString}&year=${yearString}`,
              userId,
              readDate: null,
            })),
          );
          return flocks.length;
        },
        { ifTombstoned: "skip" },
      );
      if (typeof result === "number") inserted += result;
    } catch (error) {
      // One user's failure doesn't stop the others. It is counted, not retried: QStash retries a whole run, which
      // would duplicate every notification already inserted.
      failed += 1;
      console.error("summary_notifications_failed", { userId, error: describeError(error) });
    }
  }

  console.log("New notifications: ", inserted, "failed users: ", failed);

  return NextResponse.json({ inserted, failed }, { status: 200 });
}

// The route is public in middleware, so only a request signed by QStash may
// create notifications (503 until the signing keys are configured).
export async function POST(req: NextRequest) {
  const rejected = await verifyQStashRequest(req);
  if (rejected) {
    return rejected;
  }
  return handler(req);
}

