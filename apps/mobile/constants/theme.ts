import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque/800ExtraBold";
import { InstrumentSans_400Regular } from "@expo-google-fonts/instrument-sans/400Regular";
import { InstrumentSans_500Medium } from "@expo-google-fonts/instrument-sans/500Medium";
import { InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans/600SemiBold";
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
