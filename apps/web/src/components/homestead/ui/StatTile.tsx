import type { ReactNode } from "react";

const VALUE_TONE = {
  primary: "text-hs-primary",
  warm: "text-hs-warm-text",
  action: "text-hs-action",
} as const;

/** A stat tile: the teal hero variant or the plain surface variant. */
export function StatTile({
  label,
  value,
  sub,
  variant,
  valueTone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  variant: "hero" | "plain";
  valueTone?: keyof typeof VALUE_TONE;
}) {
  const hero = variant === "hero";
  return (
    <div
      className={`flex min-w-0 flex-[1_1_150px] flex-col gap-0.5 rounded-[20px] p-4 ${
        hero ? "bg-hs-hero text-hs-hero-text" : "border border-hs-border bg-hs-surface text-hs-text"
      }`}
    >
      <div className={`min-w-0 text-[0.8125rem] ${hero ? "text-hs-hero-muted" : "text-hs-text-accent"}`}>{label}</div>
      <div
        className={`min-w-0 break-words font-display text-[2rem] font-extrabold tabular-nums ${
          valueTone ? VALUE_TONE[valueTone] : ""
        }`}
      >
        {value}
      </div>
      {sub ? (
        <div className={`min-w-0 text-xs ${hero ? "text-hs-hero-muted" : "text-hs-text-muted"}`}>{sub}</div>
      ) : null}
    </div>
  );
}
