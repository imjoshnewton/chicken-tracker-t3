import type { ReactNode } from "react";
import { SkeletonSection } from "./Skeleton";
import { StateCard } from "./StateCard";

/** What a card needs from each query it waits on (`data` undefined means not there yet). */
export type Waitable = { isError: boolean; isFetching: boolean; data: unknown; refetch(): Promise<unknown> };

/**
 * A card's state from the queries it needs: `null` once all have data (a failed background refresh
 * keeps the data shown), an error card with "Try again" when one failed, else a loading line. With
 * `hasShown`, the card already shows earlier data, so it keeps showing it (`null`) while refetching.
 */
export function waitFor(
  queries: Waitable[],
  what: string,
  hasShown = false,
  /** The section's skeleton, shown (busy, with a hidden "Loading …") instead of the loading card. */
  skeleton?: ReactNode,
): ReactNode | null {
  const missing = queries.filter((q) => q.data === undefined);
  if (missing.length === 0) return null;
  const failed = missing.filter((q) => q.isError && !q.isFetching);
  if (failed.length > 0) {
    return (
      <StateCard
        message={`Couldn't load ${what}.`}
        action={{ label: "Try again", onClick: () => failed.forEach((q) => void q.refetch()) }}
      />
    );
  }
  if (hasShown) return null;
  if (skeleton !== undefined) return <SkeletonSection label={`Loading ${what}…`}>{skeleton}</SkeletonSection>;
  return <StateCard busy message={`Loading ${what}…`} />;
}
