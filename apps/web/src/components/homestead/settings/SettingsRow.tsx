"use client";

import type { MouseEvent, ReactNode } from "react";
import { LuChevronRight } from "react-icons/lu";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";

const ROW = "flex min-h-[3.75rem] w-full min-w-0 flex-wrap items-center gap-3 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-hs-divider";

/** Holds a card's rows, so "rows after the first" counts rows only (not the card's title). */
export function SettingsRows({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col">{children}</div>;
}

/** Visible busy state for a control kept focusable (`aria-disabled`, not `disabled`). */
const ARIA_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/**
 * A settings row: title (and subtitle) on the left, then a value with a chevron when the whole row
 * is a button, or `children` (an inline control). Inside `SettingsRows`, rows after the first get a
 * divider.
 */
export function SettingsRow({
  title,
  subtitle,
  value,
  onClick,
  disabled = false,
  children,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  onClick?(e: MouseEvent<HTMLButtonElement>): void;
  /** A button row that can't be used for now: stays focusable, clicks do nothing. */
  disabled?: boolean;
  children?: ReactNode;
}) {
  const text = (
    <span className="flex min-w-0 flex-[1_1_10rem] flex-col text-left">
      <span className="min-w-0 text-[0.9375rem] font-semibold text-hs-text">{title}</span>
      {subtitle ? <span className="min-w-0 text-[0.8125rem] text-hs-text-muted">{subtitle}</span> : null}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        aria-label={value ? `${title}, ${value}` : title}
        aria-disabled={disabled || undefined}
        onClick={(e) => {
          if (!disabled) onClick(e);
        }}
        className={`${ROW} rounded-xl py-2 ${ARIA_DISABLED} ${FOCUS_RING} ${COLOR_TRANSITION}`}
      >
        {text}
        <span className="flex min-w-0 max-w-full items-center gap-1.5 text-sm text-hs-text-accent">
          {value ? (
            <span className="min-w-0 truncate" title={value}>
              {value}
            </span>
          ) : null}
          <LuChevronRight aria-hidden="true" size={16} className="shrink-0 text-hs-sage" />
        </span>
      </button>
    );
  }

  return (
    <div className={`${ROW} py-2`}>
      {text}
      {value ? <span className="min-w-0 truncate text-sm text-hs-text-muted">{value}</span> : null}
      {children}
    </div>
  );
}
