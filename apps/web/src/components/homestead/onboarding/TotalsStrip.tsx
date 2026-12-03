import { NO_VALUE, type OnboardingTotalItem } from "@flocknerd/shared";

/** Birds and Daily target on the teal strip; the highlighted total (the target) reads in the action colour. */
export function TotalsStrip({ items }: { items: OnboardingTotalItem[] }) {
  return (
    <dl className="grid min-w-0 grid-cols-2 rounded-[20px] bg-hs-hero py-3.5 text-center text-hs-hero-text">
      {items.map((item, i) => (
        <div
          key={item.label}
          className={`flex min-w-0 flex-col gap-0.5 px-2 ${i > 0 ? "border-l border-hs-hero-divider" : ""}`}
        >
          <dt className="min-w-0 text-xs text-hs-hero-muted">{item.label}</dt>
          <dd
            className={`min-w-0 break-words font-display text-[1.75rem] font-extrabold tabular-nums ${
              item.highlight ? "text-hs-action" : ""
            }`}
          >
            {item.value === NO_VALUE ? (
              <>
                <span aria-hidden="true">{NO_VALUE}</span>
                <span className="sr-only">none</span>
              </>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
