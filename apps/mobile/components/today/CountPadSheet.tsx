import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { StyleSheet } from "react-native";

import { useTheme } from "../../providers/ThemeProvider";
import { PrimaryButton, Sheet, type SheetHandle } from "../ui";

type CountPadSheetProps = { value: number; onSubmit(n: number): void };

const digitsOnly = (text: string) => text.replace(/[^0-9]/g, "").slice(0, 3);

export const CountPadSheet = forwardRef<SheetHandle, CountPadSheetProps>(function CountPadSheet(
  { value, onSubmit },
  ref,
) {
  const { colors, type, radius } = useTheme();
  const sheet = useRef<SheetHandle>(null);
  const [text, setText] = useState(String(value));
  const latestValue = useRef(value);
  latestValue.current = value;

  useImperativeHandle(ref, () => ({
    present: () => {
      // Each opening starts from the count shown on the hero.
      setText(String(latestValue.current));
      sheet.current?.present();
    },
    dismiss: () => sheet.current?.dismiss(),
  }));

  const submit = () => {
    const n = text === "" ? 0 : parseInt(text, 10);
    onSubmit(Number.isFinite(n) ? n : 0);
    sheet.current?.dismiss();
  };

  return (
    <Sheet ref={sheet} title="Eggs today">
      <BottomSheetTextInput
        value={text}
        onChangeText={(t) => setText(digitsOnly(t))}
        keyboardType="number-pad"
        maxLength={3}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        accessibilityLabel="Eggs today"
        style={[
          // No lineHeight: on iOS a single-line input with one draws its text at the top of the box.
          { fontFamily: type.bigNumber.fontFamily, fontSize: type.bigNumber.fontSize },
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radius.input,
          },
        ]}
        maxFontSizeMultiplier={1}
      />
      <PrimaryButton tone="primary" label="Set" onPress={submit} />
    </Sheet>
  );
});

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    textAlign: "center",
    paddingVertical: 14,
    fontVariant: ["tabular-nums"],
  },
});
