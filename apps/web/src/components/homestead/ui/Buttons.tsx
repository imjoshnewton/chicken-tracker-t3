"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";

/** Focus ring for controls on the teal hero card and the month strip (yellow on teal, ≥ 3:1). */
export const FOCUS_RING_ON_HERO =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hs-action";

export function focusRing(onHero?: boolean): string {
  return onHero ? FOCUS_RING_ON_HERO : FOCUS_RING;
}

type BaseProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Work in flight: sets `aria-busy` and disables the button. */
  busy?: boolean;
  /** On the teal hero card: the focus ring switches to the action colour. */
  onHero?: boolean;
};

function stateProps({ busy, disabled, type, "aria-busy": ariaBusy }: BaseProps) {
  return {
    type: type ?? "button",
    disabled: disabled || busy,
    "aria-busy": busy || ariaBusy || undefined,
  } as const;
}

/**
 * The unavailable look for a control that stays focusable (`aria-disabled`, often while busy). Every button here
 * and the outline pill carry it; raw `<button>`s that use `aria-disabled` add it themselves.
 */
export const ARIA_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const DISABLED = `disabled:cursor-not-allowed disabled:opacity-60 ${ARIA_DISABLED}`;

const PRIMARY_SIZE = {
  default: "min-h-[3.25rem] px-6 text-base",
  /** Beside outline pills in a page header (the summary's Share). */
  compact: "min-h-11 px-[22px] text-sm",
} as const;

/** The screen's (or dialog's) one primary action. */
export const PrimaryButton = forwardRef<
  HTMLButtonElement,
  BaseProps & { size?: keyof typeof PRIMARY_SIZE }
>(function PrimaryButton({ busy, onHero, size = "default", className = "", children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      {...rest}
      {...stateProps({ busy, ...rest })}
      className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-full bg-hs-action ${PRIMARY_SIZE[size]} font-semibold text-hs-on-action ${DISABLED} ${focusRing(onHero)} ${COLOR_TRANSITION} ${className}`}
    >
      {children}
    </button>
  );
});

export const OutlineButton = forwardRef<HTMLButtonElement, BaseProps & { tone?: "primary" | "warm" }>(function OutlineButton(
  { busy, onHero, tone = "primary", className = "", children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      {...rest}
      {...stateProps({ busy, ...rest })}
      className={`${OUTLINE_PILL_BASE} ${tone === "warm" ? "text-hs-warm-text" : "text-hs-primary"} ${DISABLED} ${focusRing(onHero)} ${className}`}
    >
      {children}
    </button>
  );
});

/** The outline pill shape without a text colour (callers add one). */
export const OUTLINE_PILL_BASE = `inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-full border border-hs-border bg-hs-surface px-[18px] text-sm font-semibold hover:bg-hs-bg ${ARIA_DISABLED} ${COLOR_TRANSITION}`;

/** The outline pill look, for links styled as outline buttons. */
export const OUTLINE_PILL = `${OUTLINE_PILL_BASE} text-hs-primary`;

/** A 44 px round icon button; `label` is its accessible name. */
export const IconButton = forwardRef<HTMLButtonElement, BaseProps & { label: string }>(function IconButton(
  { busy, onHero, label, className = "", children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      {...rest}
      {...stateProps({ busy, ...rest })}
      aria-label={label}
      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full ${DISABLED} ${focusRing(onHero)} ${COLOR_TRANSITION} ${className}`}
    >
      {children}
    </button>
  );
});
