"use client";

import { useSyncExternalStore } from "react";
import { chartColorsFrom, type ChartColors } from "../../../lib/screens/charts";
import { useAppearance } from "../../shell/AppearanceProvider";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeSystemDark(fn: () => void): () => void {
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

const systemDarkSnapshot = () => window.matchMedia(DARK_QUERY).matches;

/**
 * A key that changes whenever the resolved scheme can change: the chosen appearance and the OS
 * dark setting. An OS flip re-renders synchronously, so charts recolour in the same commit.
 */
export function useChartScheme(): string {
  const { appearance } = useAppearance();
  const systemDark = useSyncExternalStore(subscribeSystemDark, systemDarkSnapshot, () => false);
  return `${appearance}|${systemDark}`;
}

/**
 * The chart colours as the page resolves them now. Call only inside layout effects, after React
 * has committed the new `data-appearance`.
 */
export function readChartColors(): ChartColors {
  const scope = document.querySelector("[data-appearance]");
  if (!scope) throw new Error("readChartColors: no [data-appearance] scope");
  const style = getComputedStyle(scope);
  return chartColorsFrom((v) => style.getPropertyValue(v));
}
