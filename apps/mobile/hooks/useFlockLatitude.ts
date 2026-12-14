import { DEFAULT_LATITUDE, flockLatitude } from "@flocknerd/shared";

import { trpc } from "../lib/trpc";

/** The flock's latitude from its ZIP code: `null` while loading, the default latitude if the lookup fails. */
export function useFlockLatitude(flockId: string): number | null {
  const query = trpc.flocks.getFlockLocation.useQuery({ flockId }, { enabled: flockId !== "" });
  // Cached data wins: a failed background refetch keeps the flock's real latitude.
  if (query.data) return flockLatitude(query.data.zip);
  return query.isError ? DEFAULT_LATITUDE : null;
}

/** The latitude as a `waitFor` input: loading until it is there (a failed lookup already yields the default). */
export function latitudeWaitable(latitude: number | null) {
  return { isError: false, isFetching: latitude === null, data: latitude ?? undefined, refetch: async () => undefined };
}

/** Refetches the flock's ZIP lookup, so a pull-to-refresh retries a failed lookup instead of keeping the default latitude. */
export function useRefetchFlockLocation(flockId: string): () => Promise<unknown> {
  const utils = trpc.useUtils();
  return () => (flockId === "" ? Promise.resolve() : utils.flocks.getFlockLocation.refetch({ flockId }));
}
