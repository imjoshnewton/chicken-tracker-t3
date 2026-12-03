import type { ReactNode } from "react";
import { LuBarChart3, LuEgg, LuHistory, LuHome } from "react-icons/lu";
import type { PrimaryNavKey } from "../../lib/shell/nav";

const ICON_CLASS = "shrink-0";

/** The primary destinations' icons, shared by the sidebar and the tab bar. */
export const PRIMARY_ICONS: Record<PrimaryNavKey, ReactNode> = {
  today: <LuHome aria-hidden="true" size={20} className={ICON_CLASS} />,
  trends: <LuBarChart3 aria-hidden="true" size={20} className={ICON_CLASS} />,
  history: <LuHistory aria-hidden="true" size={20} className={ICON_CLASS} />,
  flock: <LuEgg aria-hidden="true" size={20} className={ICON_CLASS} />,
};
