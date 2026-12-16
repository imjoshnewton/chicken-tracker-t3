import {
  ONBOARDING_MAX_GROUPS,
  blankGroupForm,
  groupFormsFrom,
  groupFormsTotals,
  groupsSubmission,
} from "@flocknerd/shared";
import { useReducer, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTodayOnFocus } from "../../hooks/useToday";
import type { OnboardingState } from "../../lib/freshQuery";
import { groupSheetError, groupsReducer, type OnboardingFlow } from "../../lib/onboardingFlow";
import { trpc } from "../../lib/trpc";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "../ui/pressed";
import { GroupRow } from "./GroupRow";
import { GroupSheet, type GroupSheetHandle } from "./GroupSheet";
import { TotalsStrip } from "./TotalsStrip";
import type { RenderStepFrame } from "./WelcomeStep";

/**
 * Step 3: the flock's breed groups, each a row with a hen stepper and a sheet for its details, with running totals.
 * Holds only its forms; saving belongs to the flow (a missing flock found by the save goes through its recovery).
 */
export function BreedsStep({
  context,
  flock,
  flockName,
  flow,
  renderFrame,
}: {
  context: OnboardingState["context"] | null | undefined;
  flock: OnboardingState["flock"] | null | undefined;
  flockName: string | null;
  flow: OnboardingFlow;
  renderFrame: RenderStepFrame;
}) {
  const { colors, type } = useTheme();
  const today = useTodayOnFocus();
  const state = useSyncExternalStore(flow.subscribe, flow.state);
  const keys = useRef(0);
  const newKey = () => `group-${keys.current++}`;
  const [forms, dispatch] = useReducer(groupsReducer, undefined, () =>
    groupFormsFrom(context?.breedGroups, flock?.breeds ?? null, newKey),
  );
  // Rows that failed Continue's check; each shows its current error until it passes.
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(() => new Set());
  const sheet = useRef<GroupSheetHandle>(null);
  const save = trpc.onboarding.saveBreedGroups.useMutation();
  // Read-only while a save is in flight or has landed without moving on: a retry then only repeats the read.
  const disabled = state.holdContent;
  const totals = groupFormsTotals(forms, today).items;

  const unflag = (key: string) =>
    setFlagged((s) => {
      if (!s.has(key)) return s;
      const next = new Set(s);
      next.delete(key);
      return next;
    });

  const onContinue = () => {
    if (flow.busy() || flow.recoveryFailed()) return;
    if (flow.state().phase === "saved") {
      // The save landed: Continue retries the read only, so the forms aren't checked (or sent) again.
      void flow.submit(() => Promise.reject(new Error("unreachable: a landed save is never sent again")));
      return;
    }
    const result = groupsSubmission(forms);
    if (!result.ok) {
      const first = result.errors[0];
      if (!first) return;
      setFlagged(new Set(result.errors.map((e) => e.key)));
      // The sheet shows the error under its field, then focuses and announces it once it has opened.
      const form = forms.find((f) => f.key === first.key);
      if (form) sheet.current?.present(form, false, first.field);
      return;
    }
    void flow.submit(() => save.mutateAsync({ groups: result.groups }));
  };

  const addAnother = () => sheet.current?.present(blankGroupForm(newKey()), true);

  return renderFrame(
    <View style={styles.list} accessibilityLabel={flockName ? `Breeds in ${flockName}` : "Breeds"}>
      {forms.map((form) => {
        const error = flagged.has(form.key) ? groupSheetError(form) : null;
        return (
          <GroupRow
            key={form.key}
            form={form}
            error={error}
            disabled={disabled}
            onOpen={() => sheet.current?.present(form, false, error)}
            onStep={(delta) => dispatch({ type: "step", key: form.key, delta })}
          />
        );
      })}
      {forms.length >= ONBOARDING_MAX_GROUPS ? (
        <Text style={[type.body, styles.cap, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
          {`You can add up to ${ONBOARDING_MAX_GROUPS} breeds here, and more later in the flock settings.`}
        </Text>
      ) : (
        <Pressable
          onPress={addAnother}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Add another breed"
          accessibilityState={{ disabled }}
          style={({ pressed }) => [
            styles.add,
            { borderColor: colors.sage },
            disabled && styles.disabled,
            pressed && !disabled && pressedStyle.pressed,
          ]}
        >
          <Text style={[type.label, styles.addLabel, { color: colors.primary }]} maxFontSizeMultiplier={1.4}>
            Add another breed
          </Text>
        </Pressable>
      )}
      <GroupSheet
        ref={sheet}
        canRemove={forms.length > 1}
        onDone={(form) => {
          dispatch({ type: "put", form });
          unflag(form.key);
        }}
        onRemove={(key) => {
          dispatch({ type: "remove", key });
          unflag(key);
        }}
      />
    </View>,
    onContinue,
    <TotalsStrip items={totals} />,
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  add: {
    minHeight: 52,
    borderRadius: 20,
    borderWidth: 2,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  addLabel: { fontSize: 15 },
  cap: { fontSize: 13, textAlign: "center", paddingVertical: 8 },
  disabled: { opacity: 0.4 },
});
