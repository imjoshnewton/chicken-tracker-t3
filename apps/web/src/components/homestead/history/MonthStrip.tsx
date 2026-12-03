import { NO_VALUE, spokenValue } from "@flocknerd/shared";
import type { MonthStripCell } from "../../../lib/screens/history";

/**
 * This month at a glance: eggs, spent, cost per dozen and days logged. Four across when wide, two by
 * two on a phone (the third cell, first on its row, has no divider there).
 */
export function MonthStrip({ cells }: { cells: MonthStripCell[] }) {
  const loading = cells.length > 0 && cells.every((c) => c.value === NO_VALUE);
  return (
    <dl
      aria-busy={loading || undefined}
      className="grid min-w-0 grid-cols-2 gap-y-3 rounded-[20px] bg-hs-hero py-3 text-center text-hs-hero-text wide:grid-cols-4"
    >
      {cells.map((c, i) => (
        <div
          key={c.label}
          className={`flex min-w-0 flex-col gap-0.5 px-2 ${
            i === 0 ? "" : i === 2 ? "wide:border-l wide:border-hs-hero-divider" : "border-l border-hs-hero-divider"
          }`}
        >
          <dt className="min-w-0 text-xs text-hs-hero-muted">{c.label}</dt>
          <dd
            className={`min-w-0 font-display text-xl font-extrabold tabular-nums ${c.tone === "action" ? "text-hs-action" : ""}`}
          >
            {c.value === NO_VALUE ? (
              <>
                <span aria-hidden="true">{c.value}</span>
                <span className="sr-only">{spokenValue(c.value)}</span>
              </>
            ) : (
              c.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
