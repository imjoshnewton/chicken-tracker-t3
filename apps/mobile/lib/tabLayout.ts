/** Inactive tab labels only fit on 360 pt+ screens with three or fewer tabs. */
export function tabLayoutFor(windowWidth: number, tabCount: number): { showInactiveLabels: boolean } {
  return { showInactiveLabels: windowWidth >= 360 && tabCount <= 3 };
}
