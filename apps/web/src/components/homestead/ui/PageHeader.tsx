import type { ReactNode } from "react";

/** The page's only h1, focusable (`tabIndex={-1}`) so route changes and dialogs can return focus to it. */
export function PageHeader({
  id,
  subtitle,
  title,
  actions,
}: {
  id: string;
  subtitle?: ReactNode;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        {subtitle ? <p className="min-w-0 text-sm font-medium text-hs-text-accent">{subtitle}</p> : null}
        <h1
          id={id}
          data-page-title
          tabIndex={-1}
          title={title}
          className="min-w-0 truncate font-display text-[2.25rem] font-extrabold leading-10 text-hs-primary focus:outline-none"
        >
          {title}
        </h1>
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
