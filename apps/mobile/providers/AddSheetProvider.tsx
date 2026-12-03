import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dimensions, useWindowDimensions } from "react-native";

import { AddFormSheet } from "../components/sheets/AddFormSheet";
import { AddSheet } from "../components/sheets/AddSheet";
import { useExpenseComposer } from "../hooks/useExpenseComposer";
import { addButtonAction } from "../lib/addButton";
import { addPresenterReducer, type AddPresenterEvent, type AddPresenterState } from "../lib/addPresenter";
import { showErrorToast } from "../lib/toast";
import { useCurrentFlock } from "./CurrentFlockProvider";

type AddSheetValue = { open(): void };

const AddSheetContext = createContext<AddSheetValue | null>(null);

/**
 * Mount inside CurrentFlockProvider and the BottomSheetModalProvider so the sheet renders where the context is.
 * Add opens as a bottom sheet on narrow windows and a form sheet on wide ones; the presenter chosen at open is kept
 * until it is dismissed, whatever the window does meanwhile.
 */
export function AddSheetProvider({ children }: { children: ReactNode }) {
  const { flockId, isLoading, error, retry } = useCurrentFlock();
  const composer = useExpenseComposer();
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

  const prepare = useRef(composer.prepare);
  prepare.current = composer.prepare;

  const open = useCallback(() => {
    const action = addButtonAction({ flockId, isLoading, error });
    if (action === "loading") return showErrorToast("Still loading your flock");
    if (action === "error") {
      showErrorToast("Couldn't load your flocks. Try again.");
      retry();
      return;
    }
    if (action === "noFlock") return showErrorToast("Add a flock first");
    if (!prepare.current()) return;
    const next = dispatch({ type: "open", width: Dimensions.get("window").width });
    if (next.open === "sheet") sheet.current?.present();
  }, [flockId, isLoading, error, retry, dispatch]);

  const dismissed = useCallback(() => {
    dispatch({ type: "dismissed" });
  }, [dispatch]);

  const value = useMemo(() => ({ open }), [open]);

  return (
    <AddSheetContext.Provider value={value}>
      {children}
      <AddSheet ref={sheet} composer={composer} onDismiss={dismissed} />
      <AddFormSheet composer={composer} visible={presenter.open === "formSheet"} onClose={dismissed} />
    </AddSheetContext.Provider>
  );
}

export function useAddSheet(): AddSheetValue {
  const value = useContext(AddSheetContext);
  if (!value) throw new Error("useAddSheet must be used inside AddSheetProvider");
  return value;
}
