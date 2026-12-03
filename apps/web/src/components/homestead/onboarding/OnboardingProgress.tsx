import { onboardingProgress } from "@flocknerd/shared";

/** Five segments and "3 of 5"; announced once, as "Step 3 of 5". */
export function OnboardingProgress({ step }: { step: number }) {
  const p = onboardingProgress(step);
  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={p.total}
      aria-valuenow={p.step}
      aria-valuetext={p.accessibleLabel}
      aria-label="Setup progress"
      className="flex min-w-0 items-center gap-4"
    >
      <div aria-hidden="true" className="flex min-w-0 flex-1 gap-2">
        {p.segments.map((done, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-[3px] ${done ? "bg-hs-primary" : "bg-hs-handle"}`} />
        ))}
      </div>
      <p aria-hidden="true" className="shrink-0 text-[0.8125rem] font-semibold tabular-nums text-hs-text-accent">
        {p.label}
      </p>
    </div>
  );
}
