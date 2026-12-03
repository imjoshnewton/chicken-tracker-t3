"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { forwardRef, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { LuMoreHorizontal, LuTrash2 } from "react-icons/lu";
import { useAppearance } from "../../shell/AppearanceProvider";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { IconButton } from "../ui/Buttons";
import { ConfirmDialog } from "../ui/HsDialog";

/** Radix ships its own @types/react ReactNode (React 19 mismatch); same runtime value. */
type RadixNode = ComponentProps<typeof PopoverPrimitive.Content>["children"];
const radix = (node: ReactNode) => node as unknown as RadixNode;

const NO_MOTION = "motion-reduce:!animate-none motion-reduce:!transition-none";

/**
 * A row's "more actions" button and its menu (Delete). Delete asks first; once confirmed the dialog
 * closes at once and focus moves to `focusAfterDelete()` (the row itself is about to go). While the
 * delete is in flight the button stays focusable but does nothing (`aria-disabled`).
 */
export const RowActions = forwardRef<
  HTMLButtonElement,
  {
    label: string;
    deleteTitle: string;
    deleteMessage: string;
    onDelete(): void;
    busy: boolean;
    focusAfterDelete(): HTMLElement | null;
  }
>(function RowActions({ label, deleteTitle, deleteMessage, onDelete, busy, focusAfterDelete }, ref) {
  const { appearance } = useAppearance();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  // Set when the menu closes into the confirm step, and when the delete is confirmed.
  const toConfirm = useRef(false);
  const confirmed = useRef(false);

  const setTrigger = (el: HTMLButtonElement | null) => {
    trigger.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  return (
    <>
      <PopoverPrimitive.Root
        open={menuOpen}
        onOpenChange={(o) => {
          if (o && busy) return;
          setMenuOpen(o);
        }}
      >
        <PopoverPrimitive.Trigger asChild>
          <IconButton
            ref={setTrigger}
            label={label}
            aria-disabled={busy || undefined}
            aria-busy={busy || undefined}
            onClick={(e) => {
              // Radix skips its toggle when the click is cancelled.
              if (busy) e.preventDefault();
            }}
            className="text-hs-text-accent hover:bg-hs-bg aria-disabled:opacity-60"
          >
            <LuMoreHorizontal aria-hidden="true" size={20} />
          </IconButton>
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <div data-appearance={appearance} className="font-body text-hs-text">
            <PopoverPrimitive.Content
              align="end"
              sideOffset={4}
              collisionPadding={8}
              onCloseAutoFocus={(e) => {
                // Going on to the confirm step: the dialog takes focus, and returns it itself.
                if (toConfirm.current) e.preventDefault();
                toConfirm.current = false;
              }}
              className={`z-50 flex min-w-[10rem] flex-col rounded-[14px] border border-hs-border bg-hs-surface p-1.5 ${NO_MOTION}`}
            >
              {radix(
                <button
                  type="button"
                  onClick={() => {
                    toConfirm.current = true;
                    confirmed.current = false;
                    setMenuOpen(false);
                    setConfirmOpen(true);
                  }}
                  className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[10px] px-3 text-left text-[0.9375rem] font-semibold text-hs-warm-text hover:bg-hs-warm-muted ${FOCUS_RING} ${COLOR_TRANSITION}`}
                >
                  <LuTrash2 aria-hidden="true" size={18} />
                  Delete
                </button>,
              )}
            </PopoverPrimitive.Content>
          </div>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
      <ConfirmDialog
        open={confirmOpen}
        title={deleteTitle}
        message={deleteMessage}
        confirmLabel="Delete"
        busy={false}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          confirmed.current = true;
          setConfirmOpen(false);
          onDelete();
        }}
        returnFocusTo={() => (confirmed.current ? focusAfterDelete() : trigger.current)}
      />
    </>
  );
});
