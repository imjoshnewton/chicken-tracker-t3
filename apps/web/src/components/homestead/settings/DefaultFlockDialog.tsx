"use client";

import { createDefaultFlockChooser, refreshAfterDefaultFlock, type ChooserState } from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import toast from "react-hot-toast";
import { canSaveDefaultFlock, saveDefaultFlock } from "../../../lib/screens/settings-actions";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { FieldError } from "../flock/fields";
import { OUTLINE_PILL, OutlineButton, PrimaryButton } from "../ui/Buttons";
import { HsDialog } from "../ui/HsDialog";

/**
 * Choose the default flock (`auth.setDefaultFlock`): pick a radio, then Save (moving between radios,
 * arrow keys included, sends nothing). Saving re-reads the user before it reports
 * success; the chosen flock also becomes the current one. A save whose re-read failed offers a
 * retry of the re-read only.
 */
export function DefaultFlockDialog({
  open,
  onOpenChange,
  currentDefault,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  currentDefault: string | null;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const id = useId();
  const router = useRouter();
  const utils = trpc.useUtils();
  const setDefaultFlock = trpc.auth.setDefaultFlock.useMutation();
  const { flocks, select } = useCurrentFlock();

  const [state, setState] = useState<ChooserState>({ kind: "idle" });
  // The chooser lives as long as the dialog; its deps read the latest values through a ref.
  const deps = useRef({ setDefaultFlock, utils, select, router, onOpenChange });
  deps.current = { setDefaultFlock, utils, select, router, onOpenChange };
  const [chooser] = useState(() =>
    createDefaultFlockChooser({
      send: (flockId) => deps.current.setDefaultFlock.mutateAsync({ flockId }),
      reload: () => refreshAfterDefaultFlock(deps.current.utils),
      onSaved: (flockId) => {
        deps.current.select(flockId, null);
        deps.current.router.refresh();
        toast.success("Default flock saved");
        deps.current.onOpenChange(false);
      },
      onSendError: () => toast.error("Couldn't save. Try again."),
      onChange: setState,
    }),
  );

  const [selected, setSelected] = useState<string | null>(currentDefault);
  useEffect(() => {
    if (!open) return;
    chooser.reset();
    setSelected(currentDefault);
    // Only on opening: a refreshed default must not overwrite a pick in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chooser]);

  const busy = chooser.busy();
  const canSave = canSaveDefaultFlock(selected, currentDefault, busy);

  // Not a form: Enter on a radio must not submit. Only a click (or Enter / Space) on Save sends.
  const save = () => void saveDefaultFlock(chooser, selected, currentDefault);

  return (
    <HsDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) chooser.reset();
        onOpenChange(o);
      }}
      title="Default flock"
      closeDisabled={busy}
      returnFocusTo={returnFocusTo}
    >
      {flocks.length === 0 ? (
        <div className="flex min-w-0 flex-col items-start gap-3.5">
          <p className="text-[0.9375rem] text-hs-text-accent">Add a flock first.</p>
          <Link href="/app/flocks" className={`${OUTLINE_PILL} ${FOCUS_RING}`}>
            Go to flocks
          </Link>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-3.5">
          <fieldset aria-busy={busy || undefined} className="flex min-w-0 flex-col gap-1">
            <legend className="sr-only">Default flock</legend>
            {flocks.map((f) => (
              <label
                key={f.id}
                className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-hs-bg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hs-primary ${COLOR_TRANSITION}`}
              >
                <input
                  type="radio"
                  name={`${id}-flock`}
                  value={f.id}
                  checked={selected === f.id}
                  aria-disabled={busy || undefined}
                  onChange={() => {
                    if (!busy) setSelected(f.id);
                  }}
                  className="size-5 shrink-0 accent-hs-primary focus:outline-none"
                />
                <span title={f.name} className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium text-hs-text">
                  {f.name}
                </span>
              </label>
            ))}
          </fieldset>
          <PrimaryButton
            onClick={save}
            aria-busy={busy || undefined}
            aria-disabled={!canSave || undefined}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save"}
          </PrimaryButton>
        </div>
      )}

      {state.kind === "reloadFailed" ? (
        <div className="flex min-w-0 flex-col items-start gap-2">
          <FieldError>Saved, but couldn&apos;t refresh.</FieldError>
          <OutlineButton onClick={() => void chooser.retryReload()}>Try again</OutlineButton>
        </div>
      ) : null}
    </HsDialog>
  );
}
