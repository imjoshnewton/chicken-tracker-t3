import { z } from "zod";
import { IMAGE_MAX_BYTES, UPLOADABLE_IMAGE_TYPES } from "@flocknerd/shared";
import { router, protectedProcedure } from "../trpc";
import * as breedsService from "../../../services/breeds.service";
import * as photosService from "../../../services/photos.service";

export const breedsRouter = router({
  createBreed: protectedProcedure
    .input(
      z.object({
        name: z.string(),
        breed: z.string(),
        description: z.string().optional(),
        count: z.number(),
        averageProduction: z.number(),
        imageUrl: z.string().optional(),
        flockId: z.string(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return breedsService.createBreed(input, ctx.session.user.id);
    }),
  updateBreed: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().nullish(),
        breed: z.string(),
        description: z.string(),
        count: z.number(),
        averageProduction: z.number(),
        imageUrl: z.string(),
        flockId: z.string(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return breedsService.updateBreed(input, ctx.session.user.id);
    }),
  deleteBreed: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return breedsService.deleteBreed(input.id, ctx.session.user.id);
    }),
  /** A short-lived signed upload for a breed photo in the caller's own flock. */
  createPhotoUpload: protectedProcedure
    .input(
      z.object({
        flockId: z.string().min(1),
        breedId: z.string().min(1).optional(),
        contentType: z.enum(UPLOADABLE_IMAGE_TYPES as [string, ...string[]]),
        size: z.number().int().positive().max(IMAGE_MAX_BYTES),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return photosService.createBreedPhotoUpload(input, ctx.session.user.id);
    }),
  /**
   * Finishes a photo upload after its PUT: the server sets the object's download token itself and
   * returns the URL to save with the breed.
   */
  confirmPhotoUpload: protectedProcedure
    .input(
      z.object({
        flockId: z.string().min(1),
        breedId: z.string().min(1).optional(),
        path: z.string().min(1).max(1024),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return photosService.confirmBreedPhotoUpload(input, ctx.session.user.id);
    }),
});
