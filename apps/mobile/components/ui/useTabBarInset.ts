import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../../providers/ThemeProvider";

/** Gap between the window bottom safe area and the floating tab bar. */
export const TAB_BAR_GAP = 8;
/** Diameter of the round Add button screens place above the bar. */
export const FAB_SIZE = 56;

/** Space the floating tab bar occupies, so screens can pad their content and place round Add buttons above it. */
export function useTabBarInset(): {
  barTop: number;
  contentPaddingBottom: number;
  fabBottom: number;
  fabContentPaddingBottom: number;
} {
  const { bottom } = useSafeAreaInsets();
  const { size } = useTheme();
  const barTop = bottom + TAB_BAR_GAP + size.tabBar;
  const fabBottom = barTop + 12;
  return {
    barTop,
    contentPaddingBottom: barTop + 16,
    fabBottom,
    fabContentPaddingBottom: fabBottom + FAB_SIZE + 16,
  };
}
