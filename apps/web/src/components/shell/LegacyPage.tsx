import type { ReactNode } from "react";

/**
 * Light island for pages not yet redesigned: legacy `dark:` classes stay off inside it (see
 * DARK_VARIANT) and the old page colours apply whatever the appearance.
 */
export function LegacyPage({ children }: { children: ReactNode }) {
  return (
    <div className="hs-light min-h-full bg-[var(--color-bg)] text-[color:var(--color-text)]">
      {children}
    </div>
  );
}
