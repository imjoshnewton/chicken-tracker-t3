import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_800ExtraBold,
} from "@expo-google-fonts/bricolage-grotesque";
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from "@expo-google-fonts/instrument-sans";
import type { FontRole } from "@flocknerd/shared";

/** Font assets handed to `useFonts`. Keys are the registered family names. */
export const fontAssets = {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_800ExtraBold,
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
};

/** Maps the shared font roles to the registered family names. */
export const fontFamily: Record<FontRole, string> = {
  display: "BricolageGrotesque_800ExtraBold", // numbers, screen titles
  displaySemi: "BricolageGrotesque_600SemiBold", // section headings
  body: "InstrumentSans_400Regular",
  bodyMedium: "InstrumentSans_500Medium",
  bodySemi: "InstrumentSans_600SemiBold",
};
