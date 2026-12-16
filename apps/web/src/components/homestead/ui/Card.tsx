import { useId, type ReactNode } from "react";

/** The card's shell (also used by the loading skeletons, so they match it exactly). */
export const CARD_SHELL = "flex min-w-0 flex-col gap-3.5 rounded-[24px] border border-hs-border bg-hs-surface p-5";

/** A Homestead card: surface, border, 24 px radius, no shadow. */
export function Card({
  title,
  meta,
  children,
  className = "",
}: {
  title?: string;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={`${CARD_SHELL} ${className}`}
    >
      {title || meta ? (
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {title ? (
            <h2 id={titleId} className="min-w-0 font-display text-lg font-semibold text-hs-primary">
              {title}
            </h2>
          ) : null}
          {meta ? <div className="min-w-0 text-[0.8125rem] text-hs-text-accent">{meta}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
