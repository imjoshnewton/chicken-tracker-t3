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
  anything (design work uses them). After a new capture and render, commit both again; `out/` is what App Store
  Connect has.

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

The layout is in `template.html`:

- The caption sits on the brand primary `#385968`. The headline is Bricolage Grotesque 800 and the sub-line is
  Instrument Sans 500, loaded from the app's own `@expo-google-fonts` files.
- The screenshot below it fills 86% of the width with rounded corners and bleeds off the bottom.
- The iPad capture loses its top 80 px: iPadOS shows the real date and the app name in the status bar, which
  `simctl status_bar` cannot override and which would contradict demo mode's May 15.

Captions are limited to 2 lines of 32 characters (`bun test screenshots/captions.test.ts`). The render fails if a
caption wraps past 2 lines.
