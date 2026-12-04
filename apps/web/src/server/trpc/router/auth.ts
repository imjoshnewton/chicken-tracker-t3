import { router, publicProcedure, protectedProcedure, signedInProcedure } from "../trpc";
import { z } from "zod";
import { DELETE_ACCOUNT_CONFIRMATION } from "@flocknerd/shared";
import * as usersService from "../../../services/users.service";
import * as notificationsService from "../../../services/notifications.service";
import * as accountService from "../../../services/account.service";

export const authRouter = router({
  getSession: publicProcedure.query(({ ctx }) => {
    return ctx.auth;
  }),
  getUser: protectedProcedure
    .input(z.object({ clerkId: z.string() }))
    .query(async ({ input, ctx }) => {
      return usersService.sessionUserFor(input.clerkId, ctx.session.user);
    }),
  updateUser: protectedProcedure
    .input(
      z.object({
        name: z.string(),
        image: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      if (!ctx.session.user.id) {
        throw new Error("User id not found in session");
      }

      return usersService.updateUser(ctx.session.user.id, input);
    }),
  setDefaultFlock: protectedProcedure
    .input(
      z.object({
        flockId: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      if (!ctx.session.user.id) {
        throw new Error("User id not found in session");
      }

      return usersService.setDefaultFlock(ctx.session.user.id, input.flockId);
    }),
  getUserNotifications: protectedProcedure.query(async ({ ctx }) => {
    if (!ctx.session.user.id) {
      throw new Error("User id not found in session");
    }

    return notificationsService.getUserNotifications(ctx.session.user.id);
  }),
  getUserUnreadNotifications: protectedProcedure.query(async ({ ctx }) => {
    if (!ctx.session.user.id) {
      throw new Error("User id not found in session");
    }

    return notificationsService.getUnreadNotifications(ctx.session.user.id);
  }),
  markNotificationasRead: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      return notificationsService.markNotificationAsRead(input.id, ctx.session.user.id);
    }),
  /**
   * Deletes the signed-in account: Sign in with Apple (with a fresh native authorization code), the Clerk
   * sign-ins, every row and the photos. Works whatever the database holds, so a retry after a partial run (the
   * row tombstoned, or already gone) finishes the job.
   */
  deleteAccount: signedInProcedure
    .input(
      z.object({
        confirm: z.literal(DELETE_ACCOUNT_CONFIRMATION),
        appleAuthorizationCode: z.string().min(1).max(2048).optional(),
      }),
    )
    .mutation(({ input, ctx }) =>
      accountService.deleteAccount(ctx.clerkUserId, { appleAuthorizationCode: input.appleAuthorizationCode }),
    ),
  /** Finishes a deletion that already started (the account is tombstoned); PRECONDITION_FAILED otherwise. */
  resumeAccountDeletion: signedInProcedure.mutation(({ ctx }) =>
    accountService.resumeAccountDeletion(ctx.clerkUserId),
  ),
});
