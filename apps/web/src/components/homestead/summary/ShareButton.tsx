"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { PrimaryButton } from "../ui/Buttons";

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * "Share summary": the system share sheet where there is one, else the text copied to the clipboard.
 * Unavailable (`disabled`) or sharing, it stays focusable but does nothing (`aria-disabled`).
 */
export function ShareButton({ text, title, disabled }: { text: string; title: string; disabled: boolean }) {
  const sharing = useRef(false);
  const [busy, setBusy] = useState(false);

  const onShare = async () => {
    if (disabled || sharing.current) return;
    // Captured at the click: the text is the month on screen now.
    const data = { title, text };
    sharing.current = true;
    setBusy(true);
    try {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share(data);
          return;
        } catch (error) {
          // Closing the share sheet isn't a failure.
          if (isAbort(error)) return;
          // Any other refusal falls back to copying.
        }
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        toast.success("Summary copied");
        return;
      }
      toast.error("Couldn't share. Try again.");
    } catch {
      toast.error("Couldn't share. Try again.");
    } finally {
      sharing.current = false;
      setBusy(false);
    }
  };

  const inactive = disabled || busy;
  return (
    <PrimaryButton
      size="compact"
      aria-disabled={inactive || undefined}
      aria-busy={busy || undefined}
      onClick={() => void onShare()}
      className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
    >
      Share summary
    </PrimaryButton>
  );
}
