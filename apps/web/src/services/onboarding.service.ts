import { createId } from "@paralleldrive/cuid2";
import { db } from "@lib/db";
import {
  breedGroupListSchema,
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
import { clampOnboardingStep, needsOnboarding } from "@flocknerd/shared";
import type { DBOrTx } from "@lib/db/types";
import { withUserWriteLock } from "../data/user-lock";
import { getUserFlockStates } from "./flocks.service";
import { assertBreedOwner } from "./ownership.service";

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

async function getRequiredState(dbOrTx: DBOrTx, userId: string) {
  const existing = await onboardingRepo.getUserOnboardingState(dbOrTx, userId);

  if (!existing) {
    throw new Error("User not found");
  }

  return {
    ...existing,
    onboardingContext: normalizeFlockOnboardingContext(existing.onboardingContext),
  };
}

function getNextUnlockedStep(currentStep: number | null | undefined, nextStep: number) {
  return clampOnboardingStep(Math.max(currentStep ?? 1, nextStep));
}

export async function getOnboardingState(userId: string) {
  return getRequiredState(db, userId);
}

export async function saveWelcomeContext(userId: string, input: FlockWelcomeInput) {
  const validated = flockWelcomeSchema.parse(input);
  return withUserWriteLock(db, userId, async (tx) => {
    const existing = await getRequiredState(tx, userId);
    const onboardingContext: FlockOnboardingContext = {
      ...existing.onboardingContext,
      welcome: validated,
    };

    const [updated] = await onboardingRepo.updateUserOnboardingState(tx, userId, {
      onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
      onboardingCurrentStep: getNextUnlockedStep(existing.onboardingCurrentStep, 2),
      onboardingContext,
    });

    return {
      currentStep: updated?.onboardingCurrentStep ?? 2,
      context: onboardingContext,
    };
  });
}

/*
 * Every onboarding write runs under the user's write lock (FORBIDDEN once the
 * account is being deleted). Inside it, the save* functions read and validate
 * everything first, then write, so a validation error never follows a partial
 * write. A save that another public save wraps keeps its body in an `…InTx`
 * function that takes no lock of its own.
 */

async function saveFirstFlockInTx(tx: DBOrTx, userId: string, input: FirstFlockInput) {
  const validated = firstFlockSchema.parse({
    ...input,
    name: input.name.trim() || input.description.trim(),
  });

  const existing = await onboardingRepo.getUserOnboardingState(tx, userId);
  if (!existing) {
    throw new Error("User not found");
  }

  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  // A saved flock that isn't the user's own is treated as no saved flock.
  const savedFlockId = await ownedFlockId(tx, userId, context.flock?.flockId);
  const ownedDefaultFlock = await ownedFlockId(tx, userId, existing.defaultFlock);
  const flockId = savedFlockId || createId();
  // The context names a flock that is gone (deleted, or not the user's): its breed groups and egg log went with it,
  // so they are dropped and setup resumes at breed groups, whatever step was reached before.
  const replacesGoneFlock = Boolean(context.flock?.flockId) && !savedFlockId;
  const { breedGroups: _staleGroups, firstEggLog: _staleLog, ...flockFreeContext } = context;
  const baseContext: FlockOnboardingContext = replacesGoneFlock ? flockFreeContext : context;

  const nextContext: FlockOnboardingContext = {
    ...baseContext,
    flock: {
      flockId,
      name: validated.name,
      description: validated.description,
      type: validated.type,
    },
  };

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
    onboardingCurrentStep: replacesGoneFlock ? 3 : getNextUnlockedStep(existing.onboardingCurrentStep, 3),
    onboardingContext: nextContext,
  });

  return {
    flockId,
    currentStep: updated?.onboardingCurrentStep ?? 3,
    context: nextContext,
  };
}

export async function saveFirstFlock(userId: string, input: FirstFlockInput) {
  return withUserWriteLock(db, userId, (tx) => saveFirstFlockInTx(tx, userId, input));
}

async function saveBreedGroupsInTx(tx: DBOrTx, userId: string, input: BreedGroupListInput) {
  const validated = breedGroupListSchema.parse(input);

  const existing = await onboardingRepo.getUserOnboardingState(tx, userId);
  if (!existing) {
    throw new Error("User not found");
  }

  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  const flockId = await ownedFlockId(tx, userId, context.flock?.flockId, existing.defaultFlock);

  if (!flockId) {
    throw new Error("Create a flock before adding breed groups");
  }

  // Every existing breed id in the batch must be stored in this flock.
  for (const group of validated.groups) {
    if (group.id && !(await breedInFlock(tx, group.id, flockId))) {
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
    if (!submittedIds.has(staleBreedId) && (await breedInFlock(tx, staleBreedId, flockId))) {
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
}

export async function saveBreedGroups(userId: string, input: BreedGroupListInput) {
  return withUserWriteLock(db, userId, (tx) => saveBreedGroupsInTx(tx, userId, input));
}

async function saveFirstEggLogInTx(tx: DBOrTx, userId: string, input: FirstEggLogInput) {
  const validated = firstEggLogSchema.parse(input);

  const existing = await onboardingRepo.getUserOnboardingState(tx, userId);
  if (!existing) {
    throw new Error("User not found");
  }

  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  const flockId = await ownedFlockId(tx, userId, context.flock?.flockId, existing.defaultFlock);

  if (!flockId) {
    throw new Error("Create a flock before logging eggs");
  }

  const breedId = validated.breedId || undefined;
  if (!validated.skipped && breedId && !(await breedInFlock(tx, breedId, flockId))) {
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

  if (previousLogId) {
    await logsRepo.deleteLog(tx, previousLogId, userId);
  }

  if (logId) {
    await logsRepo.createLog(tx, {
      id: logId,
      flockId,
      // Stored as sent: the schema checked it is a YYYY-MM-DD calendar day.
      date: validated.date!,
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
}

export async function saveFirstEggLog(userId: string, input: FirstEggLogInput) {
  return withUserWriteLock(db, userId, (tx) => saveFirstEggLogInTx(tx, userId, input));
}


export async function completeOnboarding(userId: string) {
  return withUserWriteLock(db, userId, async (tx) => {
    const existing = await getRequiredState(tx, userId);

    const defaultFlock =
      (await ownedFlockId(
        tx,
        userId,
        existing.defaultFlock,
        existing.onboardingContext.flock?.flockId,
      )) ?? "";

    const [updated] = await onboardingRepo.updateUserOnboardingState(tx, userId, {
      defaultFlock,
      onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
      onboardingCompletedAt: nowIsoString(),
      onboardingCurrentStep: clampOnboardingStep(5),
      onboardingContext: existing.onboardingContext,
    });

    return {
      completedAt: updated?.onboardingCompletedAt ?? nowIsoString(),
      // Setup ends on Today.
      handoffPath: "/app",
    };
  });
}

/*
 * The app's onboarding (the `onboarding` router). The web keeps its actions above; these share their writes.
 */

/**
 * The onboarding flock is missing when the context names one that is no longer the user's own active flock, or,
 * with none named, when setup has already passed the flock step (stored step 3 or later).
 */
export function isFlockMissing(x: {
  contextFlockId: string | undefined;
  ownedActive: boolean;
  storedStep: number;
}): boolean {
  return x.contextFlockId ? !x.ownedActive : x.storedStep >= 3;
}

/** The stored state with the context flock read through the ownership-checked query. */
async function readFlockState(dbOrTx: DBOrTx, userId: string) {
  const existing = await onboardingRepo.getUserOnboardingState(dbOrTx, userId);
  if (!existing) {
    throw new Error("User not found");
  }
  const context = normalizeFlockOnboardingContext(existing.onboardingContext);
  const rawFlockId = context.flock?.flockId;
  const contextFlockId = typeof rawFlockId === "string" && rawFlockId ? rawFlockId : undefined;
  const contextFlock = contextFlockId
    ? await onboardingRepo.getOwnedFlockWithBreeds(dbOrTx, contextFlockId, userId)
    : null;
  const flockMissing = isFlockMissing({
    contextFlockId,
    ownedActive: contextFlock !== null,
    storedStep: existing.onboardingCurrentStep ?? 1,
  });
  return { existing, context, contextFlockId, contextFlock, flockMissing };
}

/**
 * Everything the app's onboarding needs on entry. `unlockedStep` is the furthest step reached (the ceiling, not the
 * screen shown); `needsOnboarding` is the web layout's rule with the same inputs.
 */
export async function getOnboardingStatus(userId: string): Promise<{
  needsOnboarding: boolean;
  unlockedStep: number;
  flockMissing: boolean;
  context: FlockOnboardingContext;
  flock: onboardingRepo.OwnedOnboardingFlock | null;
}> {
  const { existing, context, contextFlockId, contextFlock, flockMissing } = await readFlockState(db, userId);
  // The default flock stands in only when the context names no flock: a named flock that is gone is reported
  // missing with no flock, never replaced by another one.
  const flock = contextFlockId
    ? contextFlock
    : existing.defaultFlock
      ? await onboardingRepo.getOwnedFlockWithBreeds(db, existing.defaultFlock, userId)
      : null;
  const { activeFlockIds } = await getUserFlockStates(userId);

  return {
    needsOnboarding: needsOnboarding(existing, {
      activeFlockIds,
      onboardingFlockId: contextFlockId ?? null,
    }),
    unlockedStep: clampOnboardingStep(existing.onboardingCurrentStep ?? 1),
    flockMissing,
    context,
    flock,
  };
}

/**
 * When the onboarding flock is missing, sends setup back to the flock step: the flock, its breed groups and its
 * egg log leave the context (welcome stays) and the step is set to 2. Otherwise nothing is written.
 */
export async function resetOnboardingFlock(userId: string): Promise<{ reset: boolean }> {
  return withUserWriteLock(db, userId, async (tx) => {
    const { context, flockMissing } = await readFlockState(tx, userId);
    if (!flockMissing) return { reset: false };

    const { flock: _flock, breedGroups: _groups, firstEggLog: _log, ...rest } = context;
    await onboardingRepo.updateUserOnboardingState(tx, userId, {
      onboardingCurrentStep: 2,
      onboardingContext: rest,
    });
    return { reset: true };
  });
}

/**
 * The app's finish: completes only with one of the user's own active flocks as the default flock: the onboarding
 * flock, or the default flock when the context never named one. With none it throws before writing anything. The web keeps `completeOnboarding`.
 */
export async function completeOnboardingForUser(userId: string): Promise<{ completedAt: string }> {
  return withUserWriteLock(db, userId, async (tx) => {
    const existing = await onboardingRepo.getUserOnboardingState(tx, userId);
    if (!existing) {
      throw new Error("User not found");
    }
    const context = normalizeFlockOnboardingContext(existing.onboardingContext);
    // Same rule as getState: a named onboarding flock that is gone refuses (never replaced by the default flock);
    // the default flock counts only when the context never named one.
    const rawFlockId = context.flock?.flockId;
    const contextFlockId = typeof rawFlockId === "string" && rawFlockId ? rawFlockId : undefined;
    const flockId = contextFlockId
      ? await ownedFlockId(tx, userId, contextFlockId)
      : await ownedFlockId(tx, userId, existing.defaultFlock);
    if (!flockId) {
      throw new Error("Create a flock before finishing.");
    }

    const [updated] = await onboardingRepo.updateUserOnboardingState(tx, userId, {
      defaultFlock: flockId,
      onboardingStartedAt: existing.onboardingStartedAt ?? nowIsoString(),
      onboardingCompletedAt: nowIsoString(),
      onboardingCurrentStep: clampOnboardingStep(5),
      onboardingContext: context,
    });

    return { completedAt: updated?.onboardingCompletedAt ?? nowIsoString() };
  });
}

/** `saveBreedGroups` after the check that every existing group id is one of the user's own breeds, in one lock. */
export async function saveBreedGroupsForUser(userId: string, input: BreedGroupListInput) {
  return withUserWriteLock(db, userId, async (tx) => {
    // An existing group id is updated in place (and moved into the onboarding flock), so it must be one of the
    // user's own breeds. Ids are trimmed the way the schema trims them.
    for (const group of input.groups) {
      const breedId = group.id?.trim();
      if (breedId) {
        await assertBreedOwner(breedId, userId, tx);
      }
    }
    return saveBreedGroupsInTx(tx, userId, input);
  });
}

/** `saveFirstEggLog` after the check that a logged breed is one of the user's own, in one lock. */
export async function saveFirstEggLogForUser(userId: string, input: FirstEggLogInput) {
  return withUserWriteLock(db, userId, async (tx) => {
    const breedId = input.breedId?.trim();
    if (!input.skipped && breedId) {
      await assertBreedOwner(breedId, userId, tx);
    }
    return saveFirstEggLogInTx(tx, userId, input);
  });
}
