import type { ReactNode } from "react";

import { StateCard } from "../ui";

type WaitQuery = { isError: boolean; isFetching: boolean; data: unknown; refetch: () => Promise<unknown> };

/**
 * A card's state from the queries it needs: null once all have data (a failed background refresh keeps the
 * data shown), else an error card when one has failed and isn't retrying, else a loading card.
 */
export function waitFor(queries: WaitQuery[], what: string): ReactNode | null {
  const missing = queries.filter((q) => q.data === undefined);
  if (missing.length === 0) return null;
  const failed = missing.filter((q) => q.isError && !q.isFetching);
  if (failed.length > 0) {
    return (
      <StateCard
        message={`Couldn't load ${what}.`}
        actionLabel="Try again"
        onAction={() => failed.forEach((q) => void q.refetch())}
      />
    );
  }
  return <StateCard message={`Loading ${what}`} loading />;
}
