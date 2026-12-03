import { ActivityIndicator } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { Icon } from "./Icon";
import { Row } from "./Row";

export type ChoiceOption = { value: string; label: string; meta?: string };

type ChoiceListProps = {
  options: ChoiceOption[];
  selected: string | null;
  /** The option being saved: it shows a spinner and "Saving…" at full opacity, and every row is disabled until it clears. */
  busyValue?: string | null;
  disabled?: boolean;
  onSelect(value: string): void;
};

/**
 * Single-choice list of rows with a check on the selected one. Plain props only, so it can render inside a `Sheet`
 * portal: the sheet's owner reads context and passes values down.
 */
export function ChoiceList({ options, selected, busyValue = null, disabled = false, onSelect }: ChoiceListProps) {
  const { colors } = useTheme();
  const busy = busyValue !== null;
  return (
    <>
      {options.map((option, index) => {
        const isBusy = option.value === busyValue;
        const isSelected = option.value === selected;
        const meta = isBusy ? "Saving…" : option.meta;
        return (
          <Row
            key={option.value}
            title={option.label}
            meta={meta}
            metaTone="muted"
            selected={isSelected}
            busy={isBusy}
            disabled={disabled || busy}
            divider={index < options.length - 1}
            onPress={() => {
              // Choosing the current option again is a no-op, so a save is never re-sent.
              if (option.value === selected) return;
              onSelect(option.value);
            }}
            trailing={
              isBusy ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : isSelected ? (
                <Icon name="check" size={20} color={colors.success} strokeWidth={2.5} />
              ) : null
            }
          />
        );
      })}
    </>
  );
}
