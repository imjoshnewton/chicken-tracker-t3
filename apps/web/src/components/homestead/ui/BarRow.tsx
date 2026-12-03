const FILL = {
  warm: "bg-hs-warm",
  primary: "bg-hs-primary",
  alt: "bg-hs-chart-alt",
  unattributed: "bg-hs-sage",
} as const;

/** A labelled horizontal bar (e.g. eggs by breed); read as one group by its `a11yLabel`. */
export function BarRow({
  label,
  value,
  ratio,
  tone,
  a11yLabel,
}: {
  label: string;
  value: string;
  ratio: number;
  tone: keyof typeof FILL;
  a11yLabel: string;
}) {
  const clamped = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  return (
    <div role="group" aria-label={a11yLabel} className="flex min-w-0 flex-col gap-1.5">
      <div aria-hidden="true" className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <span title={label} className="min-w-0 truncate font-medium text-hs-text">
          {label}
        </span>
        <span className="shrink-0 font-semibold tabular-nums text-hs-text">{value}</span>
      </div>
      <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-[5px] bg-hs-track">
        <div className={`h-full rounded-[5px] ${FILL[tone]}`} style={{ width: `${clamped * 100}%` }} />
      </div>
    </div>
  );
}
