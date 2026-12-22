import { EGG_CONTAINER_KEY, parseEggContainer, type EggContainer } from "@flocknerd/shared";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontFamily } from "../../constants/theme";
import { useIsWide } from "../../hooks/useIsWide";
import { useTheme } from "../../providers/ThemeProvider";
import { pressedStyle } from "../ui/pressed";
import EggSceneDom from "./EggSceneDom";

// The same heights as the web app.
const HEIGHT = 132;
const HEIGHT_WIDE = 220;
const OPTIONS: { value: EggContainer; label: string }[] = [
  { value: "carton", label: "Carton" },
  { value: "basket", label: "Basket" },
];

type EggSceneProps = { eggs: number; logged: boolean };

/**
 * Today's eggs in a 3D carton or basket. Decoration only: the count, the buttons and VoiceOver never depend on it,
 * and it removes itself if the web view can't draw it.
 */
export function EggScene({ eggs, logged }: EggSceneProps) {
  const { hero } = useTheme();
  const wide = useIsWide();
  const height = wide ? HEIGHT_WIDE : HEIGHT;
  // Null until the saved choice is read, so the wrong one never flashes up first.
  const [container, setContainer] = useState<EggContainer | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const chosen = useRef(false);

  useEffect(() => {
    let live = true;
    SecureStore.getItemAsync(EGG_CONTAINER_KEY)
      .catch(() => null)
      .then((saved) => {
        if (live && !chosen.current) setContainer(parseEggContainer(saved));
      });
    return () => {
      live = false;
    };
  }, []);

  const choose = (next: EggContainer) => {
    chosen.current = true;
    setContainer(next);
    SecureStore.setItemAsync(EGG_CONTAINER_KEY, next).catch(() => {});
  };

  if (state === "failed") return null;

  return (
    <View style={[styles.wrap, wide && styles.wrapWide]}>
      <View
        style={[styles.scene, { height }]}
        // Touches pass through to the scroll view.
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {container ? (
          <EggSceneDom
            container={container}
            eggs={eggs}
            logged={logged}
            background={hero.bg}
            onReady={async () => setState("ready")}
            onFail={async () => setState("failed")}
            dom={{ scrollEnabled: false, contentInsetAdjustmentBehavior: "never", style: { height, backgroundColor: hero.bg } }}
          />
        ) : null}
        {/* Covers the web view until the first frame, so its blank page never shows. */}
        {state === "loading" ? <View style={[StyleSheet.absoluteFill, { backgroundColor: hero.bg }]} /> : null}
      </View>
      <View style={[styles.switch, { backgroundColor: hero.inset }]} accessibilityRole="radiogroup" accessibilityLabel="Show eggs in">
        {OPTIONS.map(({ value, label }) => {
          const on = container === value;
          return (
            <Pressable
              key={value}
              onPress={() => choose(value)}
              hitSlop={{ top: 7, bottom: 7 }}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.option, on && { backgroundColor: hero.text }, pressed && pressedStyle.pressed]}
            >
              <Text style={[styles.optionText, { color: on ? hero.bg : hero.text }]} maxFontSizeMultiplier={1.3}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: -8 },
  wrapWide: { gap: 8 },
  scene: { overflow: "hidden" },
  switch: { flexDirection: "row", alignSelf: "center", borderRadius: 15, padding: 2 },
  option: { minHeight: 30, paddingHorizontal: 16, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  optionText: { fontFamily: fontFamily.bodySemi, fontSize: 12 },
});
