/** Inactive tab labels only fit on 360 pt+ screens with three or fewer tabs. */
export function tabLayoutFor(windowWidth: number, tabCount: number): { showInactiveLabels: boolean } {
  return { showInactiveLabels: windowWidth >= 360 && tabCount <= 3 };
}

/** Routes the tab bar should show: Expo Router hides a `href: null` tab with `display: "none"` but keeps its route. */
export function visibleTabRoutes<T extends { key: string }>(routes: T[], isHidden: (r: T) => boolean): T[] {
  return routes.filter((r) => !isHidden(r));
}
