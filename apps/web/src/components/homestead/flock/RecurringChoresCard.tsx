"use client";

import type { ChoreScheduleRow } from "../../../lib/screens/flock";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { Card } from "../ui/Card";
import { CARD_TEXT_ACTION } from "./BreedsTable";

/**
 * The flock's recurring chores with when each is next due. A title opens the chore's edit form unless a completion
 * is pending (`isEditable`); the screen checks again at click time.
 */
export function RecurringChoresCard({
  rows,
  onAdd,
  onOpen,
  isEditable,
}: {
  rows: ChoreScheduleRow[];
  onAdd(opener: HTMLElement): void;
  onOpen(id: string, opener: HTMLElement): void;
  isEditable(id: string): boolean;
}) {
  return (
    <Card
      title="Recurring chores"
      meta={
        <button type="button" onClick={(e) => onAdd(e.currentTarget)} className={CARD_TEXT_ACTION}>
          Add chore
        </button>
      }
    >
      {rows.length === 0 ? (
        <p className="min-w-0 text-[0.9375rem] text-hs-text-muted">No recurring chores.</p>
      ) : (
        <ul className="flex min-w-0 flex-col">
          {rows.map((row) => (
            <li
              key={row.id}
              className="grid min-h-[3.25rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-hs-divider py-1 wide:grid-cols-[minmax(0,1fr)_90px_minmax(150px,auto)]"
            >
              <div className="row-span-2 flex min-w-0 wide:row-span-1">
                {isEditable(row.id) ? (
                  <button
                    type="button"
                    title={row.title}
                    onClick={(e) => onOpen(row.id, e.currentTarget)}
                    className={`min-h-11 min-w-0 truncate rounded-sm text-left text-[0.9375rem] font-semibold ${FOCUS_RING} ${COLOR_TRANSITION}`}
                  >
                    {row.title}
                  </button>
                ) : (
                  <span title={row.title} className="min-w-0 truncate text-[0.9375rem] font-semibold">
                    {row.title}
                  </span>
                )}
              </div>
              <span className="min-w-0 text-right text-sm text-hs-text-accent wide:text-left">{row.recurrence}</span>
              <span
                className={`min-w-0 text-right text-sm tabular-nums ${row.overdue ? "text-hs-warm-text" : "text-hs-text-muted"}`}
              >
                {row.next}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
