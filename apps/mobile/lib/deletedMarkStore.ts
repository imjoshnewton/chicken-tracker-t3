import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

import { DELETED_MARK_KEY, createDeletedMark, type DeletedNotice } from "./accountDeleted";

type MarkState = { loaded: boolean; notice: DeletedNotice | null };

let state: MarkState = { loaded: false, notice: null };
const listeners = new Set<() => void>();

/** The app's one deleted-account mark, kept in SecureStore. */
export const deletedMark = createDeletedMark(
  {
    get: () => SecureStore.getItemAsync(DELETED_MARK_KEY),
    set: (v) => SecureStore.setItemAsync(DELETED_MARK_KEY, v),
    clear: () => SecureStore.deleteItemAsync(DELETED_MARK_KEY),
  },
  (notice) => {
    state = { loaded: true, notice };
    listeners.forEach((l) => l());
  },
);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `loaded` turns true after the first load (or any mark/clear); `notice` is the current mark. */
export function useDeletedMark(): MarkState {
  return useSyncExternalStore(subscribe, () => state);
}
