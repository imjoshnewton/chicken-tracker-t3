"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LuCheck, LuChevronDown } from "react-icons/lu";
import { flockSwitchHref } from "../../lib/shell/nav";
import { useCurrentFlock } from "./CurrentFlockProvider";
import { COLOR_TRANSITION, FOCUS_RING } from "./NavPill";

type Variant = "sidebar" | "bar";

function boxClass(variant: Variant): string {
  const base = `flex w-full min-w-0 items-center justify-between gap-2 text-left text-hs-text ${FOCUS_RING} ${COLOR_TRANSITION}`;
  return variant === "sidebar"
    ? `${base} min-h-14 rounded-2xl border border-hs-border bg-hs-bg px-3.5`
    : `${base} min-h-11 rounded-full px-3 hover:bg-hs-bg`;
}

function Label({ variant, name }: { variant: Variant; name: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      {variant === "sidebar" ? <span className="text-xs text-hs-text-muted">Flock</span> : null}
      <span className="truncate text-[0.9375rem] font-semibold" title={name}>
        {name}
      </span>
    </span>
  );
}

/**
 * The current flock and, with two or more, a disclosure list to switch. Switching keeps the
 * page when it is a flock page (flockSwitchHref); elsewhere it only changes the selection.
 */
export function FlockSwitcher({ variant }: { variant: Variant }) {
  const { flocks, current, select } = useCurrentFlock();
  const pathname = usePathname() ?? "";
  const listId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        if (rootRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (flocks.length === 0) {
    return (
      <Link href="/app/flocks" className={boxClass(variant)}>
        <span className="truncate text-[0.9375rem] font-semibold">Add a flock</span>
      </Link>
    );
  }

  const shown = current ?? flocks[0]!;

  if (flocks.length === 1) {
    return (
      <Link
        href={`/app/flocks/${shown.id}`}
        aria-label={`Flock, ${shown.name}`}
        className={boxClass(variant)}
      >
        <Label variant={variant} name={shown.name} />
      </Link>
    );
  }

  const choose = (id: string) => {
    select(id, flockSwitchHref(pathname, window.location.search, id));
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div
      ref={rootRef}
      className="min-w-0"
      onBlur={e => {
        const next = e.relatedTarget as Node | null;
        if (open && next && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Switch flock, ${shown.name}`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(o => !o)}
        className={boxClass(variant)}
      >
        <Label variant={variant} name={shown.name} />
        <LuChevronDown aria-hidden="true" size={16} strokeWidth={2.5} className="shrink-0" />
      </button>
      <ul
        id={listId}
        hidden={!open}
        className={`max-h-[min(60vh,360px)] overflow-y-auto rounded-[14px] border border-hs-border bg-hs-surface p-1 ${
          variant === "sidebar" ? "mt-1" : "absolute left-2 right-2 top-full z-40 mt-1"
        }`}
      >
        {flocks.map(f => {
          const isCurrent = f.id === shown.id;
          return (
            <li key={f.id}>
              <button
                type="button"
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => choose(f.id)}
                className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[10px] px-3 text-left text-[0.9375rem] text-hs-text hover:bg-hs-bg ${FOCUS_RING} ${COLOR_TRANSITION} ${
                  isCurrent ? "font-semibold" : "font-medium"
                }`}
              >
                <span className="min-w-0 flex-1 truncate" title={f.name}>
                  {f.name}
                </span>
                {isCurrent ? <LuCheck aria-hidden="true" size={18} className="shrink-0" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
