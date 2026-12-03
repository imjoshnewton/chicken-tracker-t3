import { forwardRef, useImperativeHandle, useRef } from "react";
import { View } from "react-native";

import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useTheme } from "../../providers/ThemeProvider";
import { Icon, Row, Sheet, type SheetHandle } from "../ui";

type FlockSwitcherSheetProps = {
  onOpenFlock(id: string): void;
  onAddFlock(): void;
  /** Called after a selection took effect (not while a save holds the lock). */
  onSelected?(id: string): void;
};

type SwitcherListProps = {
  flocks: { id: string; name: string }[];
  currentId: string | null;
  saving: boolean;
  onSelect(id: string): void;
  onOpen(): void;
  onAdd(): void;
  currentName: string | null;
};

// Rendered inside the Sheet portal: everything arrives as props from FlockSwitcherSheet's body.
function SwitcherList({ flocks, currentId, saving, onSelect, onOpen, onAdd, currentName }: SwitcherListProps) {
  const { colors } = useTheme();
  return (
    <View>
      {flocks.map((f) => {
        const selected = f.id === currentId;
        return (
          <Row
            key={f.id}
            title={f.name}
            meta={saving ? "Saving…" : undefined}
            metaTone="muted"
            trailing={selected ? <Icon name="check" size={20} color={colors.success} /> : undefined}
            selected={selected}
            disabled={saving}
            onPress={() => onSelect(f.id)}
            accessibilityLabel={saving ? `${f.name}, saving` : f.name}
          />
        );
      })}
      {currentName ? (
        <Row
          title={`Open ${currentName}`}
          trailing={<Icon name="chevronRight" size={20} color={colors.textMuted} />}
          onPress={onOpen}
          accessibilityLabel={`Open ${currentName}`}
        />
      ) : null}
      <Row
        title="Add a flock"
        leading={<Icon name="plus" size={20} color={colors.textAccent} />}
        onPress={onAdd}
        divider={false}
        accessibilityLabel="Add a flock"
      />
    </View>
  );
}

export const FlockSwitcherSheet = forwardRef<SheetHandle, FlockSwitcherSheetProps>(function FlockSwitcherSheet(
  { onOpenFlock, onAddFlock, onSelected },
  ref,
) {
  const { flocks, flockId, flock, selectFlock, saving } = useCurrentFlock();
  const sheet = useRef<SheetHandle>(null);
  useImperativeHandle(ref, () => ({
    present: () => sheet.current?.present(),
    dismiss: () => sheet.current?.dismiss(),
  }));

  return (
    <Sheet ref={sheet} title="Flocks">
      <SwitcherList
        flocks={flocks}
        currentId={flockId}
        currentName={flock?.name ?? null}
        saving={saving}
        onSelect={(id) => {
          if (!selectFlock(id)) return;
          sheet.current?.dismiss();
          onSelected?.(id);
        }}
        onOpen={() => {
          if (!flockId) return;
          sheet.current?.dismiss();
          onOpenFlock(flockId);
        }}
        onAdd={() => {
          sheet.current?.dismiss();
          onAddFlock();
        }}
      />
    </Sheet>
  );
});
