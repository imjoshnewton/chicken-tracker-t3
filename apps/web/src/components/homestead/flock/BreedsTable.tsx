"use client";

import { NO_VALUE } from "@flocknerd/shared";
import Image from "next/image";
import { forwardRef } from "react";
import { LuChevronRight } from "react-icons/lu";
import type { FlockBreedTableRow } from "../../../lib/screens/flock";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { IconButton } from "../ui/Buttons";
import { Card } from "../ui/Card";

/** A card header's text action ("Add breed", "Add chore"). */
export const CARD_TEXT_ACTION = `inline-flex min-h-11 min-w-0 items-center rounded-sm text-[0.8125rem] font-semibold text-hs-text-accent underline underline-offset-4 ${FOCUS_RING} ${COLOR_TRANSITION}`;

const AVATAR_TONE = {
  warm: "bg-hs-warm-muted text-hs-warm-text",
  primary: "bg-hs-surface-muted text-hs-primary",
  action: "bg-hs-action-muted text-hs-on-action-muted",
} as const;

export type RatesState = "ready" | "loading" | "failed";

/** A value that may be `NO_VALUE`: screen readers say "none" instead of "en dash". */
function Value({ text }: { text: string }) {
  if (text !== NO_VALUE) return <>{text}</>;
  return (
    <>
      <span aria-hidden="true">{NO_VALUE}</span>
      <span className="sr-only">none</span>
    </>
  );
}

/** The flock's breeds: hens, eggs a day and lay rate over the last 30 days, each row opening its edit form. */
export const BreedsTable = forwardRef<
  HTMLButtonElement,
  {
    rows: FlockBreedTableRow[];
    ratesState: RatesState;
    onAdd(opener: HTMLElement): void;
    onEdit(row: FlockBreedTableRow, opener: HTMLElement): void;
    onRetryRates(): void;
  }
>(function BreedsTable({ rows, ratesState, onAdd, onEdit, onRetryRates }, addRef) {
  return (
    <Card
      title="Breeds"
      meta={
        <button ref={addRef} type="button" onClick={(e) => onAdd(e.currentTarget)} className={CARD_TEXT_ACTION}>
          Add breed
        </button>
      }
    >
      {rows.length === 0 ? (
        <p className="min-w-0 text-[0.9375rem] text-hs-text-muted">No breeds yet. Add one to set a daily target.</p>
      ) : (
        <>
          <div className="-mx-1 min-w-0 overflow-x-auto px-1 pb-1">
            <table className="w-full min-w-[480px] table-fixed border-collapse">
              <caption className="sr-only">Breeds in this flock</caption>
              <thead>
                <tr className="h-9 text-[0.8125rem] font-semibold text-hs-text-accent">
                  <th scope="col" className="text-left font-semibold">
                    Breed
                  </th>
                  <th scope="col" className="w-[70px] pl-3 text-right font-semibold">
                    Hens
                  </th>
                  <th scope="col" className="w-[102px] pl-3 text-right font-semibold">
                    Eggs a day
                  </th>
                  <th scope="col" className="w-[90px] pl-3 text-right font-semibold">
                    Lay rate
                  </th>
                  <th scope="col" className="w-14 pl-3">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-hs-divider">
                    <th scope="row" className="py-3 text-left font-normal">
                      <div className="flex min-w-0 items-center gap-3">
                        {row.imageUrl ? (
                          <Image
                            src={row.imageUrl}
                            alt=""
                            width={36}
                            height={36}
                            unoptimized
                            className="h-9 w-9 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-bold ${AVATAR_TONE[row.tone]}`}
                          >
                            {row.initials}
                          </span>
                        )}
                        <span title={row.label} className="min-w-0 truncate text-[0.9375rem] font-semibold">
                          {row.label}
                        </span>
                      </div>
                    </th>
                    <td className="pl-3 text-right text-[0.9375rem] tabular-nums">{row.hens}</td>
                    <td className="pl-3 text-right font-display text-lg font-extrabold tabular-nums text-hs-primary">
                      <Value text={row.perDay} />
                    </td>
                    <td className="pl-3 text-right text-[0.9375rem] tabular-nums text-hs-text-accent">
                      <Value text={row.layRate} />
                    </td>
                    <td className="pl-3 text-right">
                      <IconButton
                        label={row.editLabel}
                        onClick={(e) => onEdit(row, e.currentTarget)}
                        className="text-hs-text-accent hover:bg-hs-bg"
                      >
                        <LuChevronRight aria-hidden="true" className="h-4 w-4" />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ratesState === "failed" ? (
            <p role="alert" className="min-w-0 text-[0.8125rem] text-hs-warm-text">
              Couldn&apos;t load eggs a day.{" "}
              <button type="button" onClick={onRetryRates} className={CARD_TEXT_ACTION}>
                Try again.
              </button>
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
});
