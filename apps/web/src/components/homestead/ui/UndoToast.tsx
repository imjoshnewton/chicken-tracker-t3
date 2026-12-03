"use client";

import { COLOR_TRANSITION } from "../../shell/NavPill";
import { FOCUS_RING_ON_HERO } from "./Buttons";

/**
 * A short-lived "done, Undo" toast above the tab bar (bottom of the screen on wide layouts).
 * The status region stays mounted so screen readers announce the message when it appears.
 */
export function UndoToast({
  message,
  onUndo,
  visible,
}: {
  message: string;
  onUndo(): void;
  visible: boolean;
}) {
  return (
    <div role="status">
      {visible ? (
        <div className="fixed bottom-[calc(5rem+16px+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-hs-hero py-1.5 pl-5 pr-1.5 text-hs-hero-text shadow-bar wide:bottom-8">
          <span className="min-w-0 truncate text-[0.9375rem] font-medium" title={message}>
            {message}
          </span>
          <button
            type="button"
            onClick={onUndo}
            className={`min-h-11 shrink-0 rounded-full px-4 text-[0.9375rem] font-semibold text-hs-hero-text underline underline-offset-4 hover:bg-hs-hero-inset ${FOCUS_RING_ON_HERO} ${COLOR_TRANSITION}`}
          >
            Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
