/** The month's total eggs, large, with the flock's daily rate against its breed target. */
export function SummaryHeadline({
  flockName,
  headline,
}: {
  flockName: string;
  headline: { caption: string; total: string; line: string };
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_300px] flex-col justify-center gap-2 rounded-[24px] border border-hs-border bg-hs-surface p-5">
      <p className="min-w-0 truncate text-[0.8125rem] font-semibold text-hs-text-accent" title={flockName}>
        {headline.caption}
      </p>
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
        <span className="font-display text-[6rem] font-extrabold leading-[6rem] text-hs-primary tabular-nums">
          {headline.total}
        </span>
        <span className="text-lg text-hs-text-accent">eggs</span>
      </p>
      <p className="min-w-0 text-[0.9375rem] tabular-nums">{headline.line}</p>
    </div>
  );
}
