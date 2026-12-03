import { palette, radius, size, space, typeScale, type Palette } from "@flocknerd/shared";
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useColorScheme, type TextStyle } from "react-native";

import { fontFamily } from "../constants/theme";
import {
  APPEARANCE_KEY,
  createAppearanceController,
  resolveScheme,
  type Appearance,
  type AppearanceController,
  type Scheme,
} from "../lib/appearance";

export type Theme = {
  scheme: Scheme;
  colors: Palette;
  hero: typeof palette.hero;
  type: Record<keyof typeof typeScale, TextStyle>;
  radius: typeof radius;
  space: typeof space;
  size: typeof size;
};

type AppearanceContextValue = {
  appearance: Appearance;
  setAppearance: (a: Appearance) => Promise<void>;
};

const type = Object.fromEntries(
  Object.entries(typeScale).map(([name, { role, fontSize, lineHeight }]) => {
    const style: TextStyle = { fontFamily: fontFamily[role], fontSize };
    if (lineHeight !== undefined) style.lineHeight = lineHeight;
    return [name, style];
  }),
) as Theme["type"];

function buildTheme(scheme: Scheme): Theme {
  return { scheme, colors: palette[scheme], hero: palette.hero, type, radius, space, size };
}

const themes: Record<Scheme, Theme> = { light: buildTheme("light"), dark: buildTheme("dark") };

const ThemeContext = createContext<Theme>(themes.light);
const AppearanceContext = createContext<AppearanceContextValue>({
  appearance: "system",
  setAppearance: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [appearance, setAppearanceState] = useState<Appearance>("system");
  const controller = useRef<AppearanceController | null>(null);
  if (!controller.current) {
    controller.current = createAppearanceController({
      load: () => SecureStore.getItemAsync(APPEARANCE_KEY),
      save: (value) => SecureStore.setItemAsync(APPEARANCE_KEY, value),
      onChange: (value) => setAppearanceState(value),
    });
  }

  useEffect(() => {
    void controller.current?.start();
  }, []);

  const setAppearance = useCallback((next: Appearance) => controller.current!.set(next), []);

  const theme = themes[resolveScheme(appearance, systemScheme)];
  const appearanceValue = useMemo(() => ({ appearance, setAppearance }), [appearance, setAppearance]);

  return (
    <AppearanceContext.Provider value={appearanceValue}>
      <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
    </AppearanceContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

export function useAppearance(): AppearanceContextValue {
  return useContext(AppearanceContext);
}
