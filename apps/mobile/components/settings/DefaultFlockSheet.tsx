import * as Haptics from "expo-haptics";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { refreshAfterDefaultFlock } from "../../lib/refresh";
import { createDefaultFlockChooser, type ChooserState } from "../../lib/settings";
import { showErrorToast } from "../../lib/toast";
import { trpc } from "../../lib/trpc";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useTheme } from "../../providers/ThemeProvider";
import { ChoiceList, PillButton, Sheet, type SheetHandle } from "../ui";

type DefaultFlockListProps = {
  flocks: { id: string; name: string }[];
  selected: string | null;
  state: ChooserState;
  onSelect(id: string): void;
  onRetry(): void;
};

// Rendered inside the Sheet portal: everything arrives as props from DefaultFlockSheet's body.
function DefaultFlockList({ flocks, selected, state, onSelect, onRetry }: DefaultFlockListProps) {
  const { colors, type } = useTheme();
  const busyValue = state.kind === "saving" || state.kind === "reloading" ? state.id : null;
  const reloadFailed = state.kind === "reloadFailed";
  return (
    <View>
      {reloadFailed ? (
        <View style={styles.notice}>
          <Text
            style={[type.body, styles.noticeText, { color: colors.text }]}
            maxFontSizeMultiplier={1.6}
            accessibilityLiveRegion="polite"
          >
            Saved, but couldn't refresh.
          </Text>
          <PillButton label="Try again" onPress={onRetry} accessibilityLabel="Try again" />
        </View>
      ) : null}
      <ChoiceList
        options={flocks.map((f) => ({ value: f.id, label: f.name }))}
        selected={selected}
        busyValue={busyValue}
        // A saved choice whose re-read failed keeps the list closed until the re-read succeeds.
        disabled={reloadFailed}
        onSelect={onSelect}
      />
    </View>
  );
}

type DefaultFlockSheetProps = {
  /** True once a sign out is under way: no new choice is sent. */
  signOutActive?: () => boolean;
};

/**
 * The flock that opens on Today. One chooser per sheet: a new generation starts whenever the sheet opens or is
 * dismissed, so a request from an earlier opening never reports into this one. The sheet can't be closed while a
 * choice is saving or re-reading. The send and re-read hold the save lock, so a sign out waits for them.
 */
export const DefaultFlockSheet = forwardRef<SheetHandle, DefaultFlockSheetProps>(function DefaultFlockSheet(
  { signOutActive },
  ref,
) {
  const { flocks, selectFlock, beginSave } = useCurrentFlock();
  const userQuery = trpc.auth.getUser.useQuery({ clerkId: "" });
  const setDefaultFlock = trpc.auth.setDefaultFlock.useMutation();
  const utils = trpc.useUtils();
  const sheet = useRef<SheetHandle>(null);

  // The chooser lives as long as the sheet; its deps read the latest values through a ref.
  const deps = useRef({ setDefaultFlock, utils, selectFlock, beginSave, signOutActive });
  deps.current = { setDefaultFlock, utils, selectFlock, beginSave, signOutActive };
  const [state, setState] = useState<ChooserState>({ kind: "idle" });
  const chooser = useRef<ReturnType<typeof createDefaultFlockChooser> | null>(null);
  if (!chooser.current) {
    chooser.current = createDefaultFlockChooser({
      send: (flockId) => deps.current.setDefaultFlock.mutateAsync({ flockId }),
      reload: () => refreshAfterDefaultFlock(deps.current.utils),
      onSaved: (id) => {
        // Switching is refused while another save holds the lock; the default is still saved.
        deps.current.selectFlock(id);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        sheet.current?.dismiss();
      },
      onSendError: () => showErrorToast("Couldn't save. Try again."),
      onChange: setState,
      beginSave: () => deps.current.beginSave(),
      blocked: () => deps.current.signOutActive?.() ?? false,
    });
  }

  useImperativeHandle(ref, () => ({
    present: () => {
      chooser.current?.reset();
      sheet.current?.present();
    },
    dismiss: () => sheet.current?.dismiss(),
  }));

  const defaultId = (userQuery.data as { defaultFlock?: string | null } | null | undefined)?.defaultFlock ?? null;
  const busy = chooser.current.busy();

  return (
    <Sheet ref={sheet} title="Default flock" busy={busy} onDismiss={() => chooser.current?.reset()}>
      <DefaultFlockList
        flocks={flocks}
        selected={defaultId}
        state={state}
        onSelect={(id) => void chooser.current?.choose(id)}
        onRetry={() => void chooser.current?.retryReload()}
      />
    </Sheet>
  );
});

const styles = StyleSheet.create({
  notice: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 8 },
  noticeText: { flex: 1 },
});
