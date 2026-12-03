import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Dimensions, useWindowDimensions } from "react-native";

import { AddBody } from "../components/sheets/AddBody";
import { AddFormSheet } from "../components/sheets/AddFormSheet";
import { AddSheet } from "../components/sheets/AddSheet";
import { useChoreComposer } from "../hooks/useChoreComposer";
import { useExpenseComposer } from "../hooks/useExpenseComposer";
import { useToday } from "../hooks/useToday";
import { addButtonAction } from "../lib/addButton";
import { addDraftsReducer, emptyAddDrafts, type AddDrafts, type AddDraftsEvent } from "../lib/addDrafts";
import { addPresenterReducer, type AddPresenterEvent, type AddPresenterState } from "../lib/addPresenter";
import { addSheetTitle, addView, choreSeed, type AddRequest, type AddSegment, type AddView } from "../lib/addSheet";
import type { ExpenseEditTarget } from "../lib/expenseEdit";
import { showErrorToast } from "../lib/toast";
import { useCurrentFlock } from "./CurrentFlockProvider";

type AddSheetValue = {
  open(req?: AddRequest): void;
  /**
   * Opens the expense edit form; ignored while a save is in flight, Add is already showing, or the last edit's
   * refresh is still pending (`expenseEditBusy`).
   */
  editExpense(t: ExpenseEditTarget): void;
  /** An expense edit was saved and History is still re-reading it; Edit controls show busy until it settles. */
  expenseEditBusy: boolean;
};

const AddSheetContext = createContext<AddSheetValue | null>(null);

const draftsReducer = (s: AddDrafts, e: AddDraftsEvent) => addDraftsReducer(s, e, () => new Date());

/**
 * Mount inside CurrentFlockProvider and the BottomSheetModalProvider so the sheet renders where the context is.
 * Add opens as a bottom sheet on narrow windows and a form sheet on wide ones; the presenter chosen at open is kept
 * until it is dismissed, whatever the window does meanwhile. The provider owns the per-flock drafts of both forms.
 */
export function AddSheetProvider({ children }: { children: ReactNode }) {
  const { flockId, flock, isLoading, error, retry } = useCurrentFlock();
  const today = useToday();
  const [drafts, dispatchDrafts] = useReducer(draftsReducer, emptyAddDrafts);
  const [view, setView] = useState<AddView>({ kind: "segments", segment: "expense" });
  // The view to go back to when an edit is dismissed.
  const beforeEdit = useRef<AddView | null>(null);
  const [lastSegment, setLastSegment] = useState<AddSegment>("expense");

  // A request naming a flock adds the chore there; otherwise to the current flock.
  const choreTarget = useMemo(() => {
    if (view.kind === "chore") return { flockId: view.flockId, flockName: view.flockName };
    return flockId && flock ? { flockId, flockName: flock.name } : null;
  }, [view, flockId, flock]);

  const expense = useExpenseComposer(drafts, dispatchDrafts);
  const chore = useChoreComposer(choreTarget, drafts, dispatchDrafts);
  const busy = expense.saving || chore.saving;
  const title = addSheetTitle(view, expense.flockName);

  const sheet = useRef<{ present(): void }>(null);
  const { width } = useWindowDimensions();

  const [presenter, setPresenter] = useState<AddPresenterState>({ open: null });
  // Mirrors the state so open() can act on the reducer's result in the same call.
  const presenterRef = useRef(presenter);
  const dispatch = useCallback((e: AddPresenterEvent) => {
    const next = addPresenterReducer(presenterRef.current, e);
    if (next !== presenterRef.current) {
      presenterRef.current = next;
      setPresenter(next);
    }
    return next;
  }, []);

  useEffect(() => {
    dispatch({ type: "resize", width });
  }, [width, dispatch]);

  // The composers' latest functions, so open() and dismissal stay stable.
  const latest = useRef({ expense, chore, lastSegment, view, busy });
  latest.current = { expense, chore, lastSegment, view, busy };

  const open = useCallback(
    (req?: AddRequest) => {
      if (!req?.flock) {
        const action = addButtonAction({ flockId, isLoading, error });
        if (action === "loading") return showErrorToast("Still loading your flock");
        if (action === "error") {
          showErrorToast("Couldn't load your flocks. Try again.");
          retry();
          return;
        }
        if (action === "noFlock") return showErrorToast("Add a flock first");
      }
      // An open presenter keeps its view, draft and save.
      if (presenterRef.current.open !== null) return;
      const { expense: e, chore: c, lastSegment: last } = latest.current;
      const next = addView(req, last);
      // Neither form opens over a save still in flight; the segmented view also needs the current flock's expense.
      const ready = next.kind === "chore" ? c.prepare() : c.prepare() && e.prepare();
      if (!ready) return;
      const seed = choreSeed(req);
      if (seed) dispatchDrafts({ type: "seedChore", ...seed });
      setView(next);
      if (next.kind === "segments") setLastSegment(next.segment);
      const shown = dispatch({ type: "open", width: Dimensions.get("window").width });
      if (shown.open === "sheet") sheet.current?.present();
    },
    [flockId, isLoading, error, retry, dispatch],
  );

  const editExpense = useCallback(
    (t: ExpenseEditTarget) => {
      const { expense: e, view: current, busy: saving } = latest.current;
      if (saving || presenterRef.current.open !== null) return;
      if (!e.startEdit(t)) return;
      beforeEdit.current = current;
      setView({ kind: "editExpense" });
      // The presenter is chosen for the current width and kept until dismissed, as for Add.
      const shown = dispatch({ type: "open", width: Dimensions.get("window").width });
      if (shown.open === "sheet") sheet.current?.present();
    },
    [dispatch],
  );

  const onSegment = useCallback((segment: AddSegment) => {
    setView({ kind: "segments", segment });
    setLastSegment(segment);
  }, []);

  const dismissed = useCallback(() => {
    latest.current.expense.togglePicker(false);
    latest.current.chore.setPicker(null);
    if (latest.current.view.kind === "editExpense") {
      // The edit's unsaved changes go; the create drafts were never touched.
      latest.current.expense.endEdit();
      setView(beforeEdit.current ?? { kind: "segments", segment: latest.current.lastSegment });
      beforeEdit.current = null;
    }
    dispatch({ type: "dismissed" });
  }, [dispatch]);

  const expenseEditBusy = expense.editLocked;
  const value = useMemo(() => ({ open, editExpense, expenseEditBusy }), [open, editExpense, expenseEditBusy]);

  const body = (onClose: () => void, TextInputComponent: Parameters<typeof AddBody>[0]["TextInputComponent"]) => (
    <AddBody
      view={view}
      expense={expense}
      chore={chore}
      onSegment={onSegment}
      today={today}
      onClose={onClose}
      TextInputComponent={TextInputComponent}
    />
  );

  return (
    <AddSheetContext.Provider value={value}>
      {children}
      <AddSheet ref={sheet} title={title} busy={busy} onDismiss={dismissed}>
        {body}
      </AddSheet>
      <AddFormSheet title={title} busy={busy} visible={presenter.open === "formSheet"} onClose={dismissed}>
        {body}
      </AddFormSheet>
    </AddSheetContext.Provider>
  );
}

export function useAddSheet(): AddSheetValue {
  const value = useContext(AddSheetContext);
  if (!value) throw new Error("useAddSheet must be used inside AddSheetProvider");
  return value;
}
