import { isWide } from "./layout";

export type AddPresenter = "sheet" | "formSheet";
export type AddPresenterState = { open: AddPresenter | null };
export type AddPresenterEvent =
  | { type: "open"; width: number }
  | { type: "resize"; width: number }
  | { type: "dismissed" };

/**
 * Which presenter shows Add. The one chosen at open is kept until that presentation is dismissed: a resize across
 * 780 pt, saving or not, never moves the draft or the save to the other presenter.
 */
export function addPresenterReducer(s: AddPresenterState, e: AddPresenterEvent): AddPresenterState {
  switch (e.type) {
    case "open":
      if (s.open !== null) return s;
      return { open: isWide(e.width) ? "formSheet" : "sheet" };
    case "resize":
      return s;
    case "dismissed":
      return s.open === null ? s : { open: null };
  }
}
