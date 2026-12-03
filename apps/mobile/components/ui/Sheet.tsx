import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BackHandler,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { sheetSideInset } from "../../lib/layout";
import { useTheme } from "../../providers/ThemeProvider";
import { IconButton } from "./IconButton";

export type SheetHandle = { present(): void; dismiss(): void };

type SheetProps = {
  title: string;
  /** While true the sheet cannot be dismissed by the user (close button, backdrop, swipe, Android back). */
  busy?: boolean;
  /** Fires after any dismissal. */
  onDismiss?: () => void;
  /** Fires once per present, when the sheet has finished opening (so focus moves and announcements land). */
  onOpen?: () => void;
  children: ReactNode;
  accessibilityLabel?: string;
};

/**
 * Children render in a portal at the nearest BottomSheetModalProvider: read app context (current flock, add sheet,
 * navigation) in the component that owns the sheet and pass values down as props; don't call those hooks inside
 * sheet children.
 */
export const Sheet = forwardRef<SheetHandle, SheetProps>(function Sheet(
  { title, busy = false, onDismiss, onOpen, children, accessibilityLabel },
  ref,
) {
  const { colors, type, radius } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const modalRef = useRef<BottomSheetModal>(null);
  const [presented, setPresented] = useState(false);
  const opened = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      present: () => {
        opened.current = false;
        setPresented(true);
        modalRef.current?.present();
      },
      dismiss: () => modalRef.current?.dismiss(),
    }),
    [],
  );

  // Android back closes the sheet, except while a save is in flight, when it is swallowed.
  useEffect(() => {
    if (!presented) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) modalRef.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [presented, busy]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior={busy ? "none" : "close"}
        style={[props.style, { backgroundColor: colors.scrim }]}
        opacity={1}
      />
    ),
    [busy, colors.scrim],
  );

  // Resizing the content can settle the sheet again: only the first settle after a present counts as opening.
  const handleChange = useCallback(
    (index: number) => {
      if (index < 0 || opened.current) return;
      opened.current = true;
      onOpen?.();
    },
    [onOpen],
  );

  const handleDismiss = useCallback(() => {
    opened.current = false;
    setPresented(false);
    onDismiss?.();
  }, [onDismiss]);

  return (
    <BottomSheetModal
      ref={modalRef}
      enableDynamicSizing
      accessible={false}
      enablePanDownToClose={!busy}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      style={{ marginHorizontal: sheetSideInset(width) }}
      backdropComponent={renderBackdrop}
      onDismiss={handleDismiss}
      onChange={handleChange}
      accessibilityLabel={accessibilityLabel ?? title}
      backgroundStyle={{
        backgroundColor: colors.sheet,
        borderTopLeftRadius: radius.sheet,
        borderTopRightRadius: radius.sheet,
      }}
      handleStyle={styles.handleArea}
      handleIndicatorStyle={[styles.handle, { backgroundColor: colors.handle }]}
    >
      <View accessibilityViewIsModal>
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 28 + bottom },
          ]}
        >
          <View style={styles.titleRow}>
            <Text
              accessibilityRole="header"
              style={[
                type.pushedTitle,
                styles.title,
                { color: colors.primary },
              ]}
              // Capped like the Today screen title, so words don't break mid-word at the largest text sizes.
              maxFontSizeMultiplier={1.4}
            >
              {title}
            </Text>
            <IconButton
              icon="close"
              onPress={() => modalRef.current?.dismiss()}
              accessibilityLabel="Close"
              disabled={busy}
            />
          </View>
          {children}
        </BottomSheetScrollView>
      </View>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  handleArea: { paddingTop: 10, paddingBottom: 0 },
  handle: { width: 36, height: 5, borderRadius: 3 },
  content: { paddingTop: 10, paddingHorizontal: 20, gap: 14 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: { flex: 1 },
});
