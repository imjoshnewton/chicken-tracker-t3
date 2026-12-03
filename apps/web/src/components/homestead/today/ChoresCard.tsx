"use client";

import {
  choreRowView,
  choresLeft,
  type ChoreItem,
  type ChoreTask,
  type CompletionState,
} from "@flocknerd/shared";
import { LuCheck } from "react-icons/lu";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { Card } from "../ui/Card";

const META_TONE = {
  warm: "text-hs-warm-text",
  accent: "text-hs-text-accent",
  muted: "text-hs-text-muted",
} as const;

/** Today's chores: due today or overdue, plus anything completed today. */
export function ChoresCard({
  items,
  states,
  onToggle,
  onOpen,
}: {
  items: ChoreItem[];
  states: Record<string, CompletionState>;
  onToggle(task: ChoreTask): void;
  onOpen(task: ChoreTask, opener: HTMLElement): void;
}) {
  const { left, total } = choresLeft(items, states);
  return (
    <Card title="Chores" meta={total > 0 ? `${left} of ${total} left` : undefined}>
      {items.length === 0 ? (
        <p className="min-w-0 text-[0.9375rem] text-hs-text-muted">Nothing due today.</p>
      ) : (
        <ul className="flex min-w-0 flex-col">
          {items.map((item) => (
            <ChoreRow
              key={item.task.id}
              item={item}
              pending={states[item.task.id]}
              onToggle={onToggle}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function ChoreRow({
  item,
  pending,
  onToggle,
  onOpen,
}: {
  item: ChoreItem;
  pending: CompletionState | undefined;
  onToggle(task: ChoreTask): void;
  onOpen(task: ChoreTask, opener: HTMLElement): void;
}) {
  const view = choreRowView(item, pending);
  const title = item.task.title;
  const label = pending === "undoable" ? `Undo ${title}` : view.checkboxLabel;
  const metaTone = view.done ? META_TONE.muted : META_TONE[view.metaTone];

  return (
    <li className="flex min-h-12 min-w-0 items-center gap-3 border-t border-hs-divider">
      <button
        type="button"
        aria-label={label}
        aria-disabled={!view.checkboxEnabled || undefined}
        onClick={() => {
          if (view.checkboxEnabled) onToggle(item.task);
        }}
        className={`-mx-[9px] flex h-11 w-11 shrink-0 items-center justify-center rounded-full aria-disabled:cursor-default ${FOCUS_RING}`}
      >
        <span
          aria-hidden="true"
          className={`flex h-[26px] w-[26px] items-center justify-center rounded-full ${
            view.checked ? "bg-hs-success text-hs-on-primary" : "border-2 border-hs-sage bg-hs-surface"
          } ${COLOR_TRANSITION}`}
        >
          {view.checked ? <LuCheck size={14} strokeWidth={3.5} /> : null}
        </span>
      </button>
      <button
        type="button"
        title={title}
        aria-disabled={!view.openable || undefined}
        onClick={(e) => {
          if (view.openable) onOpen(item.task, e.currentTarget);
        }}
        className={`flex min-h-11 min-w-0 flex-1 items-center rounded-lg text-left text-[0.9375rem] font-medium aria-disabled:cursor-default ${
          view.done ? "text-hs-text-muted line-through" : "text-hs-text"
        } ${FOCUS_RING}`}
      >
        <span className="min-w-0 truncate">{title}</span>
        {view.hint ? <span className="sr-only">, {view.hint}</span> : null}
      </button>
      <span className={`shrink-0 text-[0.8125rem] ${metaTone}`}>{item.meta}</span>
    </li>
  );
}
