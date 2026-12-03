"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { LuX } from "react-icons/lu";
import { useAppearance } from "../../shell/AppearanceProvider";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { OutlineButton } from "./Buttons";

/** Radix ships its own @types/react ReactNode (React 19 mismatch); same runtime value. */
type RadixNode = ComponentProps<typeof DialogPrimitive.Content>["children"];
const radix = (node: ReactNode) => node as unknown as RadixNode;

const NO_MOTION = "motion-reduce:!animate-none motion-reduce:!transition-none";

function focusAfterClose(returnFocusTo?: () => HTMLElement | null | undefined) {
  const target = returnFocusTo?.();
  if (target && target.isConnected) {
    target.focus();
    return;
  }
  document.querySelector<HTMLElement>("[data-page-title]")?.focus();
}

/**
 * The Homestead dialog. Rendered in a portal, so it re-applies the appearance scope. Traps
 * focus, closes on Escape / outside click / the close button unless `closeDisabled` (e.g. while
 * saving), and returns focus to `returnFocusTo()` or else the page title.
 */
export function HsDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  closeDisabled = false,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  closeDisabled?: boolean;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const { appearance } = useAppearance();
  const block = (e: Event) => {
    if (closeDisabled) e.preventDefault();
  };
  const change = (next: boolean) => {
    if (!next && closeDisabled) return;
    onOpenChange(next);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={change}>
      <DialogPrimitive.Portal>
        <div data-appearance={appearance} className="font-body text-hs-text">
          <DialogPrimitive.Overlay className={`fixed inset-0 z-50 bg-hs-scrim ${NO_MOTION}`} />
          <DialogPrimitive.Content
            // Without a description, say so explicitly (Radix warns otherwise).
            {...(description ? {} : { "aria-describedby": undefined })}
            onEscapeKeyDown={block}
            onPointerDownOutside={block}
            onInteractOutside={block}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              focusAfterClose(returnFocusTo);
            }}
            className={`fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3.5 overflow-y-auto rounded-[28px] bg-hs-sheet p-6 shadow-dialog focus:outline-none ${NO_MOTION}`}
          >
            <div className="flex min-w-0 items-center justify-between gap-3">
              <DialogPrimitive.Title className="min-w-0 break-words font-display text-2xl font-extrabold text-hs-primary">
                {title}
              </DialogPrimitive.Title>
              <button
                type="button"
                aria-label="Close"
                aria-disabled={closeDisabled || undefined}
                onClick={() => change(false)}
                className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-hs-border bg-hs-surface text-hs-primary aria-disabled:opacity-60 ${FOCUS_RING} ${COLOR_TRANSITION}`}
              >
                <LuX aria-hidden="true" size={18} />
              </button>
            </div>
            {description ? (
              <DialogPrimitive.Description className="text-[0.9375rem] text-hs-text-accent">
                {radix(description)}
              </DialogPrimitive.Description>
            ) : null}
            {radix(children)}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * A confirmation step. Opened from inside another HsDialog it stacks above it, and closing it
 * returns focus to whatever opened it (unless `returnFocusTo` says otherwise).
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  busy,
  returnFocusTo,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
  busy: boolean;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const opener = useRef<HTMLElement | null>(null);
  // Layout effects run before Radix moves focus into the dialog, so this is still the opener.
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);

  return (
    <HsDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onCancel();
      }}
      title={title}
      description={message}
      closeDisabled={busy}
      returnFocusTo={() => returnFocusTo?.() ?? opener.current}
    >
      <div className="flex flex-wrap justify-end gap-2">
        <OutlineButton onClick={onCancel} disabled={busy}>
          Cancel
        </OutlineButton>
        <OutlineButton tone="warm" onClick={onConfirm} busy={busy}>
          {confirmLabel}
        </OutlineButton>
      </div>
    </HsDialog>
  );
}
