import { forwardRef, useImperativeHandle, useRef } from "react";

import { APPEARANCE_OPTIONS } from "../../lib/settings";
import { useAppearance } from "../../providers/ThemeProvider";
import { ChoiceList, Sheet, type SheetHandle } from "../ui";

/** System / Light / Dark. Reads the appearance here (the sheet renders in a portal) and passes plain props down. */
export const AppearanceSheet = forwardRef<SheetHandle>(function AppearanceSheet(_props, ref) {
  const { appearance, setAppearance } = useAppearance();
  const sheet = useRef<SheetHandle>(null);
  useImperativeHandle(ref, () => ({
    present: () => sheet.current?.present(),
    dismiss: () => sheet.current?.dismiss(),
  }));

  return (
    <Sheet ref={sheet} title="Appearance">
      <ChoiceList
        options={APPEARANCE_OPTIONS}
        selected={appearance}
        onSelect={(value) => {
          const option = APPEARANCE_OPTIONS.find((o) => o.value === value);
          if (!option) return;
          void setAppearance(option.value);
          sheet.current?.dismiss();
        }}
      />
    </Sheet>
  );
});
