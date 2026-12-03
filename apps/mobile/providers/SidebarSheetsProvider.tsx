import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import AddFlockModal from "../components/AddFlockModal";
import { FlockSwitcherSheet } from "../components/sheets/FlockSwitcherSheet";
import type { SheetHandle } from "../components/ui/Sheet";
import { useWideNav } from "../hooks/useWideNav";

type SidebarSheetsValue = { openSwitcher(): void; openAddFlock(): void };

const SidebarSheetsContext = createContext<SidebarSheetsValue | null>(null);

/**
 * The sidebar's flock switcher and Add-flock modal, owned by the (app) layout so they outlive the sidebar: when the
 * window drops below 780 pt the sidebar unmounts, but an open switcher stays open as the same sheet and a half-typed
 * flock keeps its draft. Mount inside CurrentFlockProvider and the BottomSheetModalProvider.
 */
export function SidebarSheetsProvider({ children }: { children: ReactNode }) {
  const { go, followSwitch } = useWideNav();
  const switcher = useRef<SheetHandle>(null);
  const [showAddFlock, setShowAddFlock] = useState(false);

  const openSwitcher = useCallback(() => switcher.current?.present(), []);
  const openAddFlock = useCallback(() => setShowAddFlock(true), []);
  const value = useMemo(() => ({ openSwitcher, openAddFlock }), [openSwitcher, openAddFlock]);

  return (
    <SidebarSheetsContext.Provider value={value}>
      {children}
      <FlockSwitcherSheet
        ref={switcher}
        onOpenFlock={(id) => go("flock", id)}
        onAddFlock={openAddFlock}
        onSelected={followSwitch}
      />
      <AddFlockModal visible={showAddFlock} onClose={() => setShowAddFlock(false)} />
    </SidebarSheetsContext.Provider>
  );
}

export function useSidebarSheets(): SidebarSheetsValue {
  const value = useContext(SidebarSheetsContext);
  if (!value) throw new Error("useSidebarSheets must be used inside SidebarSheetsProvider");
  return value;
}
