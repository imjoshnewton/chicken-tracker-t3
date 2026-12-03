import { useState } from "react";
import { useWindowDimensions, type LayoutChangeEvent } from "react-native";

import { SIDEBAR_WIDTH } from "../../lib/layout";
import { flockTableLayout } from "../../lib/flockTable";

/**
 * The Flock page cards' layout from their own measured width and the text size. Until the card is measured it
 * guesses from the window (the content frame beside the sidebar), so the first frame rarely flips.
 */
export function useFlockTableLayout() {
  const { width, fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setMeasured(e.nativeEvent.layout.width);
  const contentWidth = measured ?? width - SIDEBAR_WIDTH - 64;
  return { layout: flockTableLayout(contentWidth, fontScale), onLayout };
}
