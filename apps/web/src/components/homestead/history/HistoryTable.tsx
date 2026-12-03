"use client";

import { useRef } from "react";
import type { HistoryTableRow } from "../../../lib/screens/history";
import { RowActions } from "./RowActions";

const TAG = {
  egg: "bg-hs-surface-muted text-hs-primary",
  expense: "bg-hs-warm-muted text-hs-warm-text",
} as const;

const AMOUNT = { egg: "text-hs-primary", expense: "text-hs-warm-text" } as const;

const pageTitle = () => document.querySelector<HTMLElement>("[data-page-title]");

/**
 * Eggs and expenses as one table: date, a tagged title, breed or category, amount, row actions.
 * Narrower than 620 px it scrolls sideways inside its card; the page never does.
 */
export function HistoryTable({
  rows,
  onDelete,
  busy,
}: {
  rows: HistoryTableRow[];
  onDelete(key: string): void;
  busy(key: string): boolean;
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const latest = useRef(rows);
  latest.current = rows;

  /** After deleting `key`: the next row's actions, else the previous row's, else the page heading. */
  const focusAfter = (key: string): HTMLElement | null => {
    const list = latest.current;
    const i = list.findIndex((r) => r.key === key);
    const next = i >= 0 ? list[i + 1] : undefined;
    const prev = i > 0 ? list[i - 1] : undefined;
    return (
      (next && buttons.current.get(next.key)) || (prev && buttons.current.get(prev.key)) || pageTitle()
    );
  };

  return (
    <div className="min-w-0 overflow-x-auto rounded-[24px] border border-hs-border bg-hs-surface px-5 py-2">
      <table className="w-full min-w-[620px] table-fixed border-collapse text-left">
        <caption className="sr-only">Eggs and expenses, newest first</caption>
        <thead>
          <tr className="text-[0.8125rem] font-semibold text-hs-text-accent">
            <th scope="col" className="w-[150px] py-2.5 pr-3 font-semibold">
              Date
            </th>
            <th scope="col" className="py-2.5 pr-3 font-semibold">
              Entry
            </th>
            <th scope="col" className="w-[150px] py-2.5 pr-3 font-semibold">
              Breed or category
            </th>
            <th scope="col" className="w-[90px] py-2.5 pr-3 text-right font-semibold">
              Amount
            </th>
            <th scope="col" className="w-[44px] py-2.5">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            // Rows are at least 52 px: the 44 px actions button plus the cells' 4 px padding; they grow with text.
            <tr key={r.key} className="min-h-[3.25rem] border-t border-hs-divider">
              <td className="py-1 pr-3 text-sm text-hs-text-muted">
                <span className="block truncate" title={r.date}>
                  {r.date}
                </span>
              </td>
              <td className="py-1 pr-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TAG[r.tone]}`}>
                    {r.tag}
                  </span>
                  <span className="min-w-0 truncate text-[0.9375rem] font-semibold text-hs-text" title={r.title}>
                    {r.title}
                  </span>
                </div>
              </td>
              <td className="py-1 pr-3 text-sm text-hs-text-muted">
                <span className="block truncate" title={r.detail}>
                  {r.detail}
                </span>
              </td>
              <td
                className={`py-1 pr-3 text-right font-display text-lg font-extrabold tabular-nums ${AMOUNT[r.tone]}`}
              >
                {r.amount}
              </td>
              <td className="py-1">
                <RowActions
                  ref={(el) => {
                    if (el) buttons.current.set(r.key, el);
                    else buttons.current.delete(r.key);
                  }}
                  label={r.actionsLabel}
                  deleteTitle={r.deleteTitle}
                  deleteMessage={r.deleteMessage}
                  busy={busy(r.key)}
                  onDelete={() => onDelete(r.key)}
                  focusAfterDelete={() => focusAfter(r.key)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
