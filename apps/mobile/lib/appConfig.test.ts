import { describe, expect, test } from "bun:test";
import appJson from "../app.json";

const ios = appJson.expo.ios as {
  supportsTablet?: boolean;
  infoPlist?: Record<string, unknown>;
};

describe("app.json orientation", () => {
  test("default orientation lets the per-idiom keys decide", () => {
    expect(appJson.expo.orientation).toBe("default");
  });
  test("iPhone stays portrait", () => {
    expect(ios.infoPlist?.UISupportedInterfaceOrientations).toEqual([
      "UIInterfaceOrientationPortrait",
    ]);
  });
  test("iPad supports every orientation", () => {
    expect(ios.infoPlist?.["UISupportedInterfaceOrientations~ipad"]).toEqual([
      "UIInterfaceOrientationPortrait",
      "UIInterfaceOrientationPortraitUpsideDown",
      "UIInterfaceOrientationLandscapeLeft",
      "UIInterfaceOrientationLandscapeRight",
    ]);
  });
  test("tablet supported and not forced full screen", () => {
    expect(ios.supportsTablet).toBe(true);
    expect(ios.infoPlist?.UIRequiresFullScreen).toBeUndefined();
  });
});

describe("app.json Sign in with Apple", () => {
  test("iOS uses Apple sign in", () => {
    expect((appJson.expo.ios as { usesAppleSignIn?: boolean }).usesAppleSignIn).toBe(true);
  });
  test("the Apple authentication plugin is registered", () => {
    expect(appJson.expo.plugins as unknown[]).toContain("expo-apple-authentication");
  });
});
