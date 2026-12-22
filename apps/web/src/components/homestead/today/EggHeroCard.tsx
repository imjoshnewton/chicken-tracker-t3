"use client";

import { NO_VALUE, formatPerDay, formatTarget, type LogStatus } from "@flocknerd/shared";
import { useId, useState } from "react";
import { LuMinus, LuPlus } from "react-icons/lu";
import { parseHeroCount } from "../../../lib/screens/today";
import { COLOR_TRANSITION } from "../../shell/NavPill";
import { FOCUS_RING_ON_HERO, PrimaryButton } from "../ui/Buttons";
import { EggScene } from "./EggScene";

const eggs = (n: number) => `${n} ${n === 1 ? "egg" : "eggs"}`;

const STEP =
  `flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-hs-hero-inset text-hs-hero-text disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION}`;

/** Today's egg count on the teal hero card: stepper, typed count, readouts and the Log button. */
export function EggHeroCard({
  count,
  eggsInScene,
  justLogged,
  onChange,
  status,
  readouts,
  onLog,
  logging,
  onAddDetails,
}: {
  count: number;
  /** Eggs in the 3D carton or basket: logged today plus the draft. */
  eggsInScene: number;
  /** A log was just confirmed; the eggs hop once. */
  justLogged: boolean;
  onChange(n: number): void;
  status: LogStatus;
  readouts: { yesterday: number; average: number; target: number | null };
  onLog(): void;
  logging: boolean;
  onAddDetails(e: React.MouseEvent<HTMLButtonElement>): void;
}) {
  const id = useId();
  const titleId = `${id}-title`;
  // During a save the new total can arrive before the draft clears. Hold the scene so those eggs aren't drawn twice.
  const [sceneEggs, setSceneEggs] = useState(eggsInScene);
  if (!logging && sceneEggs !== eggsInScene) setSceneEggs(eggsInScene);
  // The big number shows the logged count while "Logged just now" is up; the stepper works on the draft.
  const shown = status.heroCount;
  const target = readouts.target !== null && readouts.target > 0 ? formatTarget(readouts.target) : NO_VALUE;
  const cells = [
    { label: "Yesterday", value: String(readouts.yesterday), tone: "" },
    { label: "7-day avg", value: formatPerDay(readouts.average), tone: "" },
    { label: "Target", value: target, tone: "text-hs-action" },
  ];

  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-4 rounded-[28px] bg-hs-hero p-6 text-hs-hero-text"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="min-w-0 text-[0.9375rem] font-semibold">
          Today&apos;s eggs
        </h2>
        <p aria-live="polite" className="min-w-0 rounded-xl bg-hs-hero-inset px-2.5 py-1 text-xs font-medium">
          {status.pill}
        </p>
      </div>

      <EggScene eggs={sceneEggs} logged={justLogged} />

      <div className="flex min-w-0 items-center justify-between gap-2">
        <button
          type="button"
          aria-label="One fewer egg"
          disabled={count <= 0}
          onClick={() => onChange(count - 1)}
          className={STEP}
        >
          <LuMinus aria-hidden="true" size={22} />
        </button>
        <input
          inputMode="numeric"
          aria-label="Eggs today"
          autoComplete="off"
          enterKeyHint="done"
          value={String(shown)}
          readOnly={logging}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const n = parseHeroCount(e.target.value);
            if (n !== null) onChange(n);
          }}
          className={`min-w-0 flex-1 rounded-2xl bg-transparent p-0 text-center font-display text-[clamp(4rem,22vw,6.5rem)] font-extrabold leading-none tabular-nums text-hs-hero-text ${FOCUS_RING_ON_HERO}`}
        />
        <button
          type="button"
          aria-label="One more egg"
          disabled={count >= 999}
          onClick={() => onChange(count + 1)}
          className={STEP}
        >
          <LuPlus aria-hidden="true" size={22} />
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {eggs(shown)}
      </p>

      <dl className="grid min-w-0 grid-cols-3 rounded-2xl bg-hs-hero-strip py-2.5 text-center">
        {cells.map((c, i) => (
          <div
            key={c.label}
            className={`flex min-w-0 flex-col gap-0.5 px-1 ${i === 1 ? "border-x border-hs-hero-divider" : ""}`}
          >
            <dt className="min-w-0 text-xs text-hs-hero-muted">{c.label}</dt>
            <dd className={`min-w-0 break-words font-display text-[1.375rem] font-extrabold tabular-nums ${c.tone}`}>
              {c.value === NO_VALUE ? (
                <>
                  <span aria-hidden="true">{NO_VALUE}</span>
                  <span className="sr-only">none</span>
                </>
              ) : (
                c.value
              )}
            </dd>
          </div>
        ))}
      </dl>

      {/* Never `disabled`: focus stays on the button while saving and after "Logged N eggs".
          `aria-disabled` says it is unavailable; the label says it is saving; onLog ignores presses. */}
      <PrimaryButton
        onHero
        aria-disabled={logging || status.buttonDisabled || undefined}
        onClick={() => {
          if (!logging && !status.buttonDisabled) onLog();
        }}
      >
        {logging ? "Logging…" : status.button}
      </PrimaryButton>
      <button
        type="button"
        onClick={onAddDetails}
        className={`min-h-11 min-w-11 self-center rounded-full px-3 text-sm font-medium text-hs-hero-muted underline underline-offset-4 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION}`}
      >
        Add details
      </button>
    </section>
  );
}
