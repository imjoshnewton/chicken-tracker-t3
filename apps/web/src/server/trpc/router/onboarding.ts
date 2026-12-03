import { TRPCError } from "@trpc/server";
import { MISSING_ACCOUNT_MESSAGE } from "@flocknerd/shared";
import {
  breedGroupListSchema,
  firstEggLogSchema,
  firstFlockSchema,
  flockWelcomeSchema,
} from "@lib/onboarding";
import { protectedProcedure, router } from "../trpc";
import * as onboardingService from "../../../services/onboarding.service";

/**
 * The service's plain errors as tRPC codes: a step that needs the flock first is PRECONDITION_FAILED (its message
 * is shown), a user row that is gone is UNAUTHORIZED. TRPCErrors (NOT_FOUND for a foreign breed) pass through;
 * anything else is rethrown as is.
 */
async function mapped<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    if (error instanceof Error) {
      if (error.message.startsWith("Create a flock before")) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: error.message, cause: error });
      }
      if (error.message === "User not found") {
        throw new TRPCError({ code: "UNAUTHORIZED", message: MISSING_ACCOUNT_MESSAGE, cause: error });
      }
    }
    throw error;
  }
}

/** The app's onboarding: the same services as the web's onboarding actions, for the session user only. */
export const onboardingRouter = router({
  getState: protectedProcedure.query(({ ctx }) =>
    mapped(() => onboardingService.getOnboardingStatus(ctx.session.user.id)),
  ),

  saveWelcome: protectedProcedure.input(flockWelcomeSchema).mutation(({ input, ctx }) =>
    mapped(async () => {
      const result = await onboardingService.saveWelcomeContext(ctx.session.user.id, input);
      return { unlockedStep: result.currentStep };
    }),
  ),

  saveFirstFlock: protectedProcedure.input(firstFlockSchema).mutation(({ input, ctx }) =>
    mapped(async () => {
      const result = await onboardingService.saveFirstFlock(ctx.session.user.id, input);
      return { unlockedStep: result.currentStep, flockId: result.flockId };
    }),
  ),

  saveBreedGroups: protectedProcedure.input(breedGroupListSchema).mutation(({ input, ctx }) =>
    mapped(async () => {
      const result = await onboardingService.saveBreedGroupsForUser(ctx.session.user.id, input);
      return { unlockedStep: result.currentStep, flockId: result.flockId };
    }),
  ),

  saveFirstEggLog: protectedProcedure.input(firstEggLogSchema).mutation(({ input, ctx }) =>
    mapped(async () => {
      const result = await onboardingService.saveFirstEggLogForUser(ctx.session.user.id, input);
      return { unlockedStep: result.currentStep };
    }),
  ),

  resetFlock: protectedProcedure.mutation(({ ctx }) =>
    mapped(() => onboardingService.resetOnboardingFlock(ctx.session.user.id)),
  ),

  finish: protectedProcedure.mutation(({ ctx }) =>
    mapped(() => onboardingService.completeOnboardingForUser(ctx.session.user.id)),
  ),
});
