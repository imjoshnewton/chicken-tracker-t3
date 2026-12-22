"use client";

import type { EggScene as Scene } from "@flocknerd/egg-scene";
import { EGG_CONTAINER_KEY, parseEggContainer, type EggContainer } from "@flocknerd/shared";
import { useEffect, useRef, useState } from "react";
import { COLOR_TRANSITION } from "../../shell/NavPill";
import { FOCUS_RING_ON_HERO } from "../ui/Buttons";

const OPTIONS: { value: EggContainer; label: string }[] = [
  { value: "carton", label: "Carton" },
  { value: "basket", label: "Basket" },
];

/**
 * Today's eggs in a 3D carton or basket. Decoration only: the count and the buttons never depend on it, its code
 * loads after the page, and it removes itself where the browser can't draw it.
 */
export function EggScene({ eggs, logged }: { eggs: number; logged: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  // Null until the saved choice is read, which only the browser can do.
  const [container, setContainer] = useState<EggContainer | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const latest = useRef({ container, eggs });
  // Starts at the first value, so opening the page on an already logged day doesn't hop.
  const wasLogged = useRef(logged);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(EGG_CONTAINER_KEY);
    } catch {}
    setContainer(parseEggContainer(saved));
  }, []);

  useEffect(() => {
    latest.current = { container, eggs };
    if (container) scene.current?.show(container, eggs);
  }, [container, eggs]);

  const known = container !== null;
  useEffect(() => {
    if (!known) return;
    let gone = false;
    const fail = () => {
      if (!gone) setState("failed");
    };
    import("@flocknerd/egg-scene").then(({ mountEggScene }) => {
      if (gone || !host.current) return;
      scene.current = mountEggScene(host.current, {
        container: latest.current.container ?? "carton",
        eggs: latest.current.eggs,
        onReady: () => setState("ready"),
        onFail: fail,
      });
    }, fail);
    return () => {
      gone = true;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [known]);

  useEffect(() => {
    if (logged && !wasLogged.current) scene.current?.hop();
    wasLogged.current = logged;
  }, [logged]);

  const choose = (next: EggContainer) => {
    setContainer(next);
    try {
      localStorage.setItem(EGG_CONTAINER_KEY, next);
    } catch {}
  };

  if (state === "failed") return null;

  return (
    <div className="flex min-w-0 flex-col sm:gap-2">
      <div
        ref={host}
        aria-hidden="true"
        className={`h-[132px] sm:h-[220px] min-w-0 motion-safe:transition-opacity motion-safe:duration-300 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
      />
      <fieldset className="mx-auto flex min-w-0 rounded-full bg-hs-hero-inset p-0.5">
        <legend className="sr-only">Show eggs in</legend>
        {OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={container === value}
            onClick={() => choose(value)}
            // Drawn 34px tall like the phone app; the ::after makes the tap area 44px.
            className={`relative min-h-[30px] rounded-full px-4 after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-[''] text-xs font-semibold ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION} ${
              container === value ? "bg-hs-hero-text text-hs-hero" : "text-hs-hero-text"
            }`}
          >
            {label}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
