# App Store screenshots

Captures the app in demo mode (`EXPO_PUBLIC_DEMO=1`, see `../README.md`) on the iOS Simulator, then renders each
capture under its caption at Apple's store sizes.

| Set | Size (portrait) | App Store Connect display type | Shots |
|---|---|---|---|
| iPhone 6.9" | 1320 × 2868 | `APP_IPHONE_67` | 01–05 |
| iPad 13" | 2064 × 2752 | `APP_IPAD_PRO_3GEN_129` | 01–05 |

Captions, shot ids and devices are in `captions.ts`.

## Run

From `apps/mobile`:

```sh
./screenshots/capture.sh          # both devices (or: capture.sh iphone | capture.sh ipad)
bun screenshots/render.ts         # both devices (or: render.ts iphone | render.ts ipad)
```

- `capture.sh` writes `screenshots/raw/{iphone,ipad}/NN-name.png`.
- `render.ts` empties `screenshots/out/<device>/` and writes `NN-name.png` there, the files to upload. It checks each
  one's size.
- Both folders are committed, so the current store images and plain app screens can be seen without running
  anything (design work uses them). After a new capture and render, commit both again. `out/` should match what App
  Store Connect has; upload it again whenever the frame or captions change.

## What capture.sh does

1. Checks that Xcode finished its first-launch setup. If not, run `sudo xcodebuild -runFirstLaunch`. It also checks
   that `xcrun simctl` answers within 30 s, and that port 8081 is free, since the app must load the demo bundle.
2. Creates fresh simulators, "FlockNerd Shots iPhone" and "FlockNerd Shots iPad", on the newest iOS runtime that
   supports one of the types below (device-specific runtimes such as an "iPhone Duo" build are skipped), and deletes them on exit. Your own simulators are never touched. A fresh device has no saved sign-out or appearance,
   so the demo app starts signed in and in light mode. Device types, best first:
   - iPhone: iPhone 17 Pro Max, iPhone 16 Pro Max
   - iPad: iPad Pro 13-inch (M5), iPad Pro 13-inch (M4), iPad Air 13-inch (M3), iPad Air 13-inch (M2)

   If none is installed it lists the types that are and stops. Add one to `IPHONE_TYPES` or `IPAD_TYPES`, or
   install a newer runtime in Xcode > Settings > Components.
3. Sets light appearance and the status bar to 9:41, full battery (not charging), full signal.
4. Starts Metro with `EXPO_PUBLIC_DEMO=1`. Builds the Debug app once with `xcodebuild` (running
   `expo prebuild` first if there is no `ios/` folder) and installs it with `simctl` on each device. `expo run:ios`
   is not used because Xcode 27 replaced Simulator.app with DeviceHub, and Expo refuses to run without it.
   Maestro gets a 3-minute driver start-up timeout, since its first run after an Xcode update compiles the driver.
5. Runs `flows/iphone.yaml` and `flows/ipad.yaml` with Maestro (`brew install maestro`). The flows open each screen
   by `flocknerd://` link and wait for it to load. A screen showing "Couldn't load …" fails the run, which usually
   means a missing fixture in `lib/demo/fixtures.ts`. Shot 3 is the monthly summary for the most recent complete
   June before demo mode's May 15 (`month.ts`), passed in as `SUMMARY_MONTH`.

Metro, build and Maestro logs stay in the temp folder printed at the end.

## Render

`render.ts` uses Playwright's Chromium. The first time, download it:

```sh
bunx playwright install chromium
```

If Playwright's Chromium cannot be downloaded, point both scripts at an installed Chrome with
`CHROME_PATH=/path/to/chrome`.

The layout is in `template.html`:

- Two grounds alternate through the set (`ground` in `captions.ts`): teal `#385968` and cream `#FEF9F6`. The first
  three shots, which are what search shows, read teal, cream, teal.
- Each caption has a small label (`eyebrow`), the headline in Bricolage Grotesque 800 and the sub-line in Instrument
  Sans 500, loaded from the app's own `@expo-google-fonts` files. The `accent` phrase of the headline takes the
  accent color: action yellow on teal, warm on cream.
- The capture sits in a dark device bezel and bleeds off the bottom, placed so the tab bar is never half cut. Behind
  it is a large egg one tone off the ground, with a small accent egg at the device's shoulder.
- The iPad capture loses its top 80 px: iPadOS shows the real date and the app name in the status bar, which
  `simctl status_bar` cannot override and which would contradict demo mode's May 15.

Captions are limited to 2 lines of 32 characters and eyebrows to 18 characters (`bun test screenshots`). The render
fails if a caption wraps past 2 lines or an eyebrow wraps at all.

## Creative assets

```sh
bun screenshots/creative.ts
```

Writes Apple's three optional creative assets to `screenshots/creative/`, which is committed like `out/`:

| File | Size | Art safe area | Shows |
|---|---|---|---|
| `product-page-header.png` | 3840 × 1646 | 1646 × 661 at (1097, 493) | The hen and wordmark over chart bars |
| `search-results.jpg` | 3840 × 2560 | 2168 × 1030 at (836, 765) | The Trends caption beside the raw iPhone Trends capture |
| `universal.png` | 5244 × 2950 | 1402 × 962 at (1921, 660) | The hen above the wordmark over chart bars |

- Sizes and safe areas are from Apple's creative assets specifications, read 2026-12-16. Check them again before
  relying on them after a long gap.
- The script fails if the hen, the wordmark or the search caption falls outside the safe area. The phone in the search
  image runs past it on purpose.
- The hen is drawn from the icon layers in `assets/icon/layers/`. The search caption is shot 2's headline and sub-line
  from `captions.ts`; change `SEARCH_SHOT` in `creative.ts` to use another shot.
- Run it again after a new capture, since the search image contains a raw screenshot.
- Before uploading, use Preview in App Store Connect to confirm the artwork sits inside the safe area on each device.
  That has not been done from here.
