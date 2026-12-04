import { flock, user } from "@lib/db/schema-postgres";
import type { FlockOnboardingContext } from "@lib/onboarding";
import type { DBOrTx } from "@lib/db/types";
import { and, eq } from "drizzle-orm";

export async function getUserOnboardingState(dbOrTx: DBOrTx, userId: string) {
  const [record] = await dbOrTx
    .select({
      id: user.id,
      defaultFlock: user.defaultFlock,
      onboardingStartedAt: user.onboardingStartedAt,
      onboardingCompletedAt: user.onboardingCompletedAt,
      onboardingCurrentStep: user.onboardingCurrentStep,
      onboardingContext: user.onboardingContext,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  return record;
}

export async function updateUserOnboardingState(
  dbOrTx: DBOrTx,
  userId: string,
  data: {
    defaultFlock?: string;
    onboardingStartedAt?: string | null;
    onboardingCompletedAt?: string | null;
    onboardingCurrentStep?: number;
    onboardingContext?: FlockOnboardingContext;
  },
) {
  return dbOrTx
    .update(user)
    .set(data)
    .where(eq(user.id, userId))
    .returning();
}

export type OwnedOnboardingFlock = {
  id: string;
  name: string;
  type: string | null;
  breeds: {
    id: string;
    name: string | null;
    breed: string | null;
    description: string | null;
    count: number;
    averageProduction: number;
    deleted: boolean;
  }[];
};

/** The user's own active flock with every breed, soft-deleted ones included (exported for SQL tests). */
export function ownedFlockWithBreedsQuery(dbOrTx: DBOrTx, flockId: string, userId: string) {
  return dbOrTx.query.flock.findFirst({
    where: and(eq(flock.id, flockId), eq(flock.userId, userId), eq(flock.deleted, false)),
    with: { breeds: true },
  });
}

/**
 * The onboarding flock, only when it is the user's own and not deleted; null otherwise. Unlike `getFlockById`
 * it checks ownership in the query and keeps deleted breeds (flagged), so the app can show what was removed.
 */
export async function getOwnedFlockWithBreeds(
  dbOrTx: DBOrTx,
  flockId: string,
  userId: string,
): Promise<OwnedOnboardingFlock | null> {
  const found = await ownedFlockWithBreedsQuery(dbOrTx, flockId, userId);
  if (!found) return null;
  return {
    id: found.id,
    name: found.name,
    type: found.type ?? null,
    breeds: (found.breeds ?? []).map((b) => ({
      id: b.id,
      name: b.name ?? null,
      breed: b.breed ?? null,
      description: b.description ?? null,
      count: b.count,
      averageProduction: b.averageProduction,
      deleted: b.deleted === true,
    })),
  };
}
