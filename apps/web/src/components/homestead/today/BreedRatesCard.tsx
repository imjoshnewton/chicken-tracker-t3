import { breedRateA11yLabel, formatPerDay, type BreedRateRow } from "@flocknerd/shared";
import Link from "next/link";
import { FOCUS_RING } from "../../shell/NavPill";
import { BarRow } from "../ui/BarRow";
import { Card } from "../ui/Card";

/** Eggs a day by breed over the last 30 days. */
export function BreedRatesCard({ rows, flockHref }: { rows: BreedRateRow[]; flockHref: string }) {
  return (
    <Card title="By breed" meta="eggs a day">
      {rows.length === 0 ? (
        <p className="min-w-0 text-[0.9375rem] text-hs-text-accent">
          <Link
            href={flockHref}
            className={`inline-flex min-h-11 items-center rounded-sm font-semibold text-hs-primary underline underline-offset-4 ${FOCUS_RING}`}
          >
            Add breeds to see eggs by breed.
          </Link>
        </p>
      ) : (
        <div className="flex min-w-0 flex-col gap-3.5">
          {rows.map((row) => (
            <BarRow
              key={row.key}
              label={row.label}
              value={formatPerDay(row.perDay)}
              ratio={row.ratio}
              tone={row.tone}
              a11yLabel={breedRateA11yLabel(row)}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

