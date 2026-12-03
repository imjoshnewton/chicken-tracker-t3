import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../../providers/ThemeProvider";

/** Space the floating tab bar occupies, so screens can pad their content and place round Add buttons above it. */
export function useTabBarInset(): {
  barTop: number;
  contentPaddingBottom: number;
  fabBottom: number;
  fabContentPaddingBottom: number;
} {
  const { bottom } = useSafeAreaInsets();
  const { size } = useTheme();
  const barTop = bottom + 8 + size.tabBar;
  const fabBottom = barTop + 12;
  return {
    barTop,
    contentPaddingBottom: barTop + 16,
    fabBottom,
    fabContentPaddingBottom: fabBottom + 56 + 16,
  };
}
