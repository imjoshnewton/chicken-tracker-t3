import { NO_VALUE } from "@flocknerd/shared";

/** Birds, breeds and today's target on the teal strip (`flockStripItems`), with the season note beneath. */
export function FlockStrip({
  items,
  note,
}: {
  items: { label: string; value: string; tone?: "action" }[];
  note?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dl className="grid min-w-0 grid-cols-3 rounded-[20px] bg-hs-hero py-3 text-center text-hs-hero-text">
        {items.map((item, i) => (
          <div
            key={item.label}
            className={`flex min-w-0 flex-col gap-0.5 px-1 ${i > 0 ? "border-l border-hs-hero-divider" : ""}`}
          >
            <dt className="min-w-0 text-xs text-hs-hero-muted">{item.label}</dt>
            <dd
              className={`min-w-0 break-words font-display text-xl font-extrabold tabular-nums ${
                item.tone === "action" ? "text-hs-action" : ""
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
      {note ? <p className="min-w-0 px-1 text-[0.8125rem] text-hs-text-muted">{note}</p> : null}
    </div>
  );
}
