import { formatMoney } from "@flocknerd/shared";
import type { SpendingRow } from "../../../lib/screens/trends";
import { BarRow } from "../ui/BarRow";
import { Card } from "../ui/Card";

/** Spending by category over the range; each bar is the category's share of the total. */
export function SpendingCard({
  rows,
  total,
  emptyText = "No expenses in this range.",
}: {
  rows: SpendingRow[];
  total: number;
  /** Shown when there are no expenses. */
  emptyText?: string;
}) {
  return (
    <Card title="Spending" meta={`${formatMoney(total, { whole: true })} total`}>
      {rows.length === 0 ? (
        <p className="min-w-0 text-[0.9375rem] text-hs-text-accent">{emptyText}</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-3.5">
          {rows.map((row) => (
            <BarRow
              key={row.key}
              label={row.label}
              value={row.value}
              ratio={row.ratio}
              tone={row.tone}
              a11yLabel={`${row.label}, ${row.value}, ${Math.round(row.ratio * 100)}% of spending`}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
