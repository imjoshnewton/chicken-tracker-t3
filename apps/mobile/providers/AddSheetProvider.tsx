import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from "react";

import { AddSheet } from "../components/sheets/AddSheet";
import { showErrorToast } from "../lib/toast";
import { useCurrentFlock } from "./CurrentFlockProvider";

type AddSheetValue = { open(): void };

const AddSheetContext = createContext<AddSheetValue | null>(null);

/** Mount inside CurrentFlockProvider and the BottomSheetModalProvider so the sheet renders where the context is. */
export function AddSheetProvider({ children }: { children: ReactNode }) {
  const { flockId } = useCurrentFlock();
  const sheet = useRef<{ present(): void }>(null);

  const open = useCallback(() => {
    if (!flockId) {
      showErrorToast("Add a flock first");
      return;
    }
    sheet.current?.present();
  }, [flockId]);

  const value = useMemo(() => ({ open }), [open]);

  return (
    <AddSheetContext.Provider value={value}>
      {children}
      <AddSheet ref={sheet} />
    </AddSheetContext.Provider>
  );
}

export function useAddSheet(): AddSheetValue {
  const value = useContext(AddSheetContext);
  if (!value) throw new Error("useAddSheet must be used inside AddSheetProvider");
  return value;
}
