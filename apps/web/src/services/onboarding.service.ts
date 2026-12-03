import { createId } from "@paralleldrive/cuid2";
import { format } from "date-fns";

import { db } from "@lib/db";
import { withTransaction } from "@lib/db/utils";
import {
  breedGroupListSchema,
  clampFlockOnboardingStep,
  firstEggLogSchema,
  firstFlockSchema,
  flockWelcomeSchema,
  normalizeFlockOnboardingContext,
  type BreedGroupListInput,
  type FirstEggLogInput,
  type FirstFlockInput,
  type FlockOnboardingContext,
  type FlockWelcomeInput,
} from "@lib/onboarding";
import * as breedsRepo from "../data/breeds.repository";
import * as flocksRepo from "../data/flocks.repository";
import * as logsRepo from "../data/logs.repository";
import * as onboardingRepo from "../data/onboarding.repository";
import { TRPCError } from "@trpc/server";
import { getUserFlockLandingPath } from "./flocks.service";

type DBOrTx = Parameters<typeof flocksRepo.getFlockBasic>[0];

/**
 * The first candidate that is one of the user's own (not deleted) flocks, or
 * null. Saved onboarding context and the default flock are re-checked on use:
 * they may predate ownership checks on setDefaultFlock.
 */
async function ownedFlockId(
  dbOrTx: DBOrTx,
  userId: string,
  ...candidates: Array<string | null | undefined>
): Promise<string | null> {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const found = await flocksRepo.getFlockBasic(dbOrTx, candidate);
    if (found && !found.deleted && found.userId === userId) {
      return candidate;
    }
  }
  return null;
}

/**
 * For pages: the saved onboarding/default flock to show, only if it is the
 * user's own (not deleted) flock; null otherwise.
 */
export async function findOwnedFlockId(
  userId: string,
  ...candidates: Array<string | null | undefined>
): Promise<string | null> {
  return ownedFlockId(db, userId, ...candidates);
}

/** True when the breed is stored in the given flock. */
async function breedInFlock(dbOrTx: DBOrTx, breedId: string, flockId: string) {
  return (await breedsRepo.getBreedFlockId(dbOrTx, breedId)) === flockId;
}

function nowIsoString() {
  return new Date().toISOString();
}

async function getRequiredState(userId: string) {
  const existing = await onboardingRepo.getUserOnboardingState(db, userId);

  if (!existing) {
    throw new Error("User not found");
  }

  return {
    ...existing,
    onboardingContext: normalizeFlockOnboardingContext(existing.onboardingContext),
  };
}

function getNextUnlockedStep(currentStep: number | null | undefined, nextStep: number) {
  return clampFlockOnboardingStep(Math.max(currentStep ?? 1, nextStep));
}

export async function getOnboardingState(userId: string) {
  return getRequiredState(userId);
}

export async function saveWelcomeContext(userId: string, input: FlockWelcomeInput) {
  const validated = flockWelcomeSchema.parse(input);
  const existing = await getRequiredState(userId);
  const onboardingContext: FlockOnboardingContext = {
    ...existing.onboardingContext,
    welcome: validated,
  };

  const [updated] = await onboardingRepo.updateUserOnboardingState(db, userId, {
    onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
    onboardingCurrentStep: getNextUnlockedStep(existing.onboardingCurrentStep, 2),
    onboardingContext,
  });

  return {
    currentStep: updated?.onboardingCurrentStep ?? 2,
    context: onboardingContext,
  };
}

/*
 * The save* functions below read and validate everything first (outside the
 * retrying transaction), then run a write-only callback. A validation error
 * therefore never happens after a partial write, and ids are generated once
 * so a retry writes the same rows.
 */

export async function saveFirstFlock(userId: string, input: FirstFlockInput) {
  const validated = firstFlockSchema.parse({
    ...input,
    name: input.name.trim() || input.description.trim(),
  });

  const existing = await onboardingRepo.getUserOnboardingState(db, userId);
  if (!existing) {
    throw new Error("User not found");
  }

  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  // A saved flock that isn't the user's own is treated as no saved flock.
  const savedFlockId = await ownedFlockId(db, userId, context.flock?.flockId);
  const ownedDefaultFlock = await ownedFlockId(db, userId, existing.defaultFlock);
  const flockId = savedFlockId || createId();

  const nextContext: FlockOnboardingContext = {
    ...context,
    flock: {
      flockId,
      name: validated.name,
      description: validated.description,
      type: validated.type,
    },
  };

  return withTransaction(async (tx) => {
    if (savedFlockId) {
      await flocksRepo.updateFlock(tx, flockId, {
        name: validated.name,
        description: validated.description,
        type: validated.type,
        imageUrl: "",
      });
    } else {
      await flocksRepo.createFlock(tx, {
        id: flockId,
        userId,
        name: validated.name,
        description: validated.description,
        type: validated.type,
        imageUrl: "",
      });
    }

    const [updated] = await onboardingRepo.updateUserOnboardingState(tx, userId, {
      defaultFlock: ownedDefaultFlock || flockId,
      onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
      onboardingCurrentStep: getNextUnlockedStep(existing.onboardingCurrentStep, 3),
      onboardingContext: nextContext,
    });

    return {
      flockId,
      currentStep: updated?.onboardingCurrentStep ?? 3,
      context: nextContext,
    };
  }, { maxRetries: 2, operation: "Save first flock" });
}

export async function saveBreedGroups(userId: string, input: BreedGroupListInput) {
  const validated = breedGroupListSchema.parse(input);

  const existing = await onboardingRepo.getUserOnboardingState(db, userId);
  if (!existing) {
    throw new Error("User not found");
  }

  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  const flockId = await ownedFlockId(db, userId, context.flock?.flockId, existing.defaultFlock);

  if (!flockId) {
    throw new Error("Create a flock before adding breed groups");
  }

  // Every existing breed id in the batch must be stored in this flock.
  for (const group of validated.groups) {
    if (group.id && !(await breedInFlock(db, group.id, flockId))) {
      throw new TRPCError({ code: "NOT_FOUND" });
    }
  }

  const groups = validated.groups.map((group) => ({
    ...group,
    breedId: group.id || createId(),
    isNew: !group.id,
    description: group.description ?? "",
  }));
  const submittedIds = new Set(groups.map((group) => group.breedId));

  // Only stale breeds still stored in this flock may be removed.
  const previousBreedIds = new Set(
    (context.breedGroups ?? []).map((group) => group.id).filter(Boolean) as string[],
  );
  const staleBreedIds: string[] = [];
  for (const staleBreedId of previousBreedIds) {
    if (!submittedIds.has(staleBreedId) && (await breedInFlock(db, staleBreedId, flockId))) {
      staleBreedIds.push(staleBreedId);
    }
  }

  const nextContext: FlockOnboardingContext = {
    ...context,
    breedGroups: groups.map((group) => ({
      id: group.breedId,
      name: group.name,
      breed: group.breed,
      description: group.description,
      count: group.count,
      averageProduction: group.averageProduction,
    })),
  };

  return withTransaction(async (tx) => {
    for (const group of groups) {
      const row = {
        id: group.breedId,
        flockId,
        name: group.name,
        breed: group.breed,
        description: group.description,
        count: group.count,
        averageProduction: group.averageProduction,
        imageUrl: "",
      };
      if (group.isNew) {
        await breedsRepo.createBreed(tx, row);
      } else {
        await breedsRepo.updateBreed(tx, row);
      }
    }

    for (const staleBreedId of staleBreedIds) {
      await breedsRepo.deleteBreed(tx, staleBreedId);
    }

    const [updated] = await onboardingRepo.updateUserOnboardingState(tx, userId, {
      onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
      onboardingCurrentStep: getNextUnlockedStep(existing.onboardingCurrentStep, 4),
      onboardingContext: nextContext,
    });

    return {
      currentStep: updated?.onboardingCurrentStep ?? 4,
      context: nextContext,
      flockId,
    };
  }, { maxRetries: 2, operation: "Save breed groups" });
}

export async function saveFirstEggLog(userId: string, input: FirstEggLogInput) {
  const validated = firstEggLogSchema.parse(input);

  const existing = await onboardingRepo.getUserOnboardingState(db, userId);
  if (!existing) {
    throw new Error("User not found");
  }

  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  const flockId = await ownedFlockId(db, userId, context.flock?.flockId, existing.defaultFlock);

  if (!flockId) {
    throw new Error("Create a flock before logging eggs");
  }

  const breedId = validated.breedId || undefined;
  if (!validated.skipped && breedId && !(await breedInFlock(db, breedId, flockId))) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const previousLogId = context.firstEggLog?.logId;
  const logId = validated.skipped ? undefined : createId();
  const firstEggLog: FlockOnboardingContext["firstEggLog"] = logId
    ? {
        skipped: false,
        logId,
        date: validated.date,
        count: validated.count,
        breedId,
        notes: validated.notes || "",
      }
    : { skipped: true };

  const nextContext: FlockOnboardingContext = {
    ...context,
    firstEggLog,
  };

  return withTransaction(async (tx) => {
    if (previousLogId) {
      await logsRepo.deleteLog(tx, previousLogId, userId);
    }

    if (logId) {
      await logsRepo.createLog(tx, {
        id: logId,
        flockId,
        date: format(new Date(validated.date!), "yyyy-MM-dd"),
        count: validated.count!,
        breedId,
        notes: validated.notes || undefined,
      });
    }

    const [updated] = await onboardingRepo.updateUserOnboardingState(tx, userId, {
      onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
      onboardingCurrentStep: getNextUnlockedStep(existing.onboardingCurrentStep, 5),
      onboardingContext: nextContext,
    });

    return {
      currentStep: updated?.onboardingCurrentStep ?? 5,
      context: nextContext,
    };
  }, { maxRetries: 2, operation: "Save first egg log" });
}

export async function completeOnboarding(userId: string) {
  const existing = await getRequiredState(userId);
  const handoffPath = await getUserFlockLandingPath(userId);

  const defaultFlock =
    (await ownedFlockId(
      db,
      userId,
      existing.defaultFlock,
      existing.onboardingContext.flock?.flockId,
    )) ?? "";

  const [updated] = await onboardingRepo.updateUserOnboardingState(db, userId, {
    defaultFlock,
    onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
    onboardingCompletedAt: nowIsoString(),
    onboardingCurrentStep: clampFlockOnboardingStep(5),
    onboardingContext: existing.onboardingContext,
  });

  return {
    completedAt: updated?.onboardingCompletedAt ?? nowIsoString(),
    handoffPath,
  };
}
