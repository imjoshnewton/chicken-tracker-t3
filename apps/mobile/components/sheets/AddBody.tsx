import type { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import type { DateOnly } from "@flocknerd/shared";
import { StyleSheet, TextInput, View } from "react-native";

import type { ChoreComposer } from "../../hooks/useChoreComposer";
import type { ExpenseComposer } from "../../hooks/useExpenseComposer";
import type { AddSegment, AddView } from "../../lib/addSheet";
import { SegmentedControl } from "../ui";
import { ChoreForm } from "./ChoreForm";
import { ExpenseForm } from "./AddSheet";

const segmentOptions: { value: AddSegment; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "chore", label: "Chore" },
];

type AddBodyProps = {
  view: AddView;
  expense: ExpenseComposer;
  chore: ChoreComposer;
  onSegment(s: AddSegment): void;
  today: DateOnly;
  /** Closes the presenter rendering this body; a save closes the presenter that started it. */
  onClose(): void;
  TextInputComponent: typeof TextInput | typeof BottomSheetTextInput;
};

/** What both Add presenters show: the Expense / Chore segments and the active form, or a flock's chore form alone. */
export function AddBody({ view, expense, chore, onSegment, today, onClose, TextInputComponent }: AddBodyProps) {
  const choreForm = (
    <ChoreForm
      composer={chore}
      today={today}
      onSave={() => void chore.save(onClose)}
      TextInputComponent={TextInputComponent}
    />
  );

  const expenseForm = (submitLabel?: string) =>
    expense.draft ? (
      <ExpenseForm
        draft={expense.draft}
        today={expense.today}
        saving={expense.saving}
        showPicker={expense.showPicker}
        onPatch={expense.patch}
        onTogglePicker={expense.togglePicker}
        onSave={() => void expense.save(onClose)}
        error={expense.error}
        fields={expense.fields}
        submitLabel={submitLabel}
        TextInputComponent={TextInputComponent}
      />
    ) : null;

  if (view.kind === "chore") return choreForm;
  // The edit form alone; once the edit ends (saved, deleted, dismissed) nothing shows while the presenter closes.
  if (view.kind === "editExpense") return expense.editing ? expenseForm("Save changes") : null;

  return (
    <View style={styles.body}>
      <SegmentedControl
        options={segmentOptions}
        value={view.segment}
        onChange={onSegment}
        size="full"
        accessibilityLabel="What to add"
        disabled={expense.saving || chore.saving}
      />
      {view.segment === "chore" ? choreForm : expenseForm()}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
});
