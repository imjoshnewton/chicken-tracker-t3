# App Store screenshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repeatable App Store screenshots for FlockNerd: real app screens, running on the iOS Simulator with built-in demo data, framed with captions at Apple's exact sizes.

**Architecture:**
- **Demo mode** is set by `EXPO_PUBLIC_DEMO=1`, only in local development builds.
  - Metro swaps `@clerk/clerk-expo` for a signed-in stub.
  - The tRPC client swaps its HTTP link for a link that answers from typed fixtures.
  - Screens don't change. Release builds refuse the flag.
- **Capture:** a Maestro flow opens each screen by deep link on an iPhone 6.9" and an iPad 13" simulator and saves raw PNGs.
- **Render:** an HTML template places each raw PNG under a caption, and Playwright renders it at the store size.

**Tech Stack:** Expo SDK 54, expo-router, tRPC v11 client links, Metro `resolveRequest`, Maestro, Playwright, bun.

**Spec:** Josh, 2026-12-15: "Also design and capture the screenshots." This is the App Store submission step. Design calls are recorded below as the controller's (Josh handed over the how).

## Global Constraints

- Always use bun. Targeted tests only (`bun test <path>`). No CI.
- Demo mode must never reach a store build:
  - `releaseEnvProblems` reports `EXPO_PUBLIC_DEMO` set to any non-empty value.
  - The Metro alias and the fixture link are active only when `process.env.EXPO_PUBLIC_DEMO === "1"`.
- No network, Clerk, Neon or production access in demo mode or capture.
- Store copy must not say "free" or name a price.
- Sizes and Apple display types:
  - iPhone 6.9" is 1320×2868 portrait, display type `APP_IPHONE_67`.
  - iPad 13" is 2064×2752 portrait, display type `APP_IPAD_PRO_3GEN_129`.
- Captions are at most 2 lines and 32 characters per line.
  - Headline font: Bricolage Grotesque 800.
  - Sub-line font: Instrument Sans 500.
  - Colors come from the shared Homestead tokens (`packages/shared` theme tokens). Use the brand primary `#385968` for the background, with light text.
- The app runs in light mode for the captures.
- The status bar shows 9:41, a full battery and full signal (`xcrun simctl status_bar … override`).

## Design calls (controller)

There are 6 iPhone shots and 5 iPad shots, in this order:

| # | Screen | Route | Headline | Sub-line |
|---|---|---|---|---|
| 1 | Today | `/` | Count today's eggs in a tap | By breed or the whole flock |
| 2 | Today, scrolled to the week card | `/` | A target that follows the seasons | Set by daylight where you live |
| 3 | Trends | `/trends` | Spot a drop in laying early | Every breed against its target |
| 4 | Monthly summary, most recent complete June | `/flocks/<id>/summary?month=<YYYY-06>` | Every month, summed up | Share it with one tap |
| 5 | Flock | `/flocks/<id>` | Every breed in one place | Hens, lay rates and chores |
| 6 | History, expenses | `/history` | Know what your eggs cost | Feed and supplies by month |

- The iPad uses shots 1, 3, 4, 5 and 6 in their wide layouts.
- If shot 2 can't show a distinct week card with its season note on the iPad, the iPad set skips it.

**Demo flock:** "Hillside Flock", ZIP 17201 (south-central Pennsylvania).

| Breed | Hens | Typical eggs per year |
|---|---|---|
| Black Australorp | 4 | 250 |
| Barred Rock | 3 | 260 |
| Buff Orpington | 3 | 200 |
| Easter Egger | 2 | 240 |

**Egg logs:**
- There are 430 days of daily logs, so the most recent complete June is always covered, generated from `seasonalTarget` with a deterministic noise of ±15% (seeded PRNG, no `Math.random`).
- So December reads close to target, June is full, and a dip of 3 low days 10–12 days ago gives Trends something to show.

**Other demo data:**
- Expenses: feed every 2 weeks ($28–34), plus bedding, grit and oyster shell each month.
- Chores: "Change the water" (daily, due today), "Clean the coop" (weekly), "Refill feed" (every 3 days).
- Demo user: "Sam Rivera", `sam@example.com`, onboarding finished, 2 unread notifications.

## Review Focus

1. **A store build with demo mode.**
   - If `EXPO_PUBLIC_DEMO=1` leaks into `build-ios.sh --app-store`, the release check must fail before archiving. Test this in `releaseEnv.test.js`.
2. **A screen calls a procedure with no fixture.**
   - The fixture link returns a tRPC error naming the path, never hangs, so a missing fixture shows up in the capture run.
   - Test: an unknown path errors.
3. **Mutations in demo mode** (a Log tap during capture) succeed as no-ops that return a fixture-shaped value, so no error toast appears in a shot.
4. **Fixture shapes drift from the API.**
   - Fixtures are typed with `inferRouterOutputs<AppRouter>`, so `tsc` in apps/mobile fails when the router output changes.
5. **Dates.** Fixtures are built relative to the device's local today (`localDay`), so captures on any date show recent data.
   - Test: today's daily total is present in `getDailyTotals` for a range ending today.

---

### Task 1: Demo mode (Clerk stub, fixture link, release guard)

**Files:**
- Create:
  - `apps/mobile/lib/demo/clerk.tsx`, the stub of every `@clerk/clerk-expo` export the app imports: `ClerkProvider`, `ClerkLoaded`, `useAuth`, `useUser`, `useSignIn`, `useSignUp`, `useSSO`, `useSignInWithApple`, and any other name the app imports (grep first).
    - `useAuth` returns `{ isLoaded: true, isSignedIn: true, userId: "demo", getToken: async () => "demo", signOut: async () => {} }`.
    - `useUser` returns the demo user with `externalAccounts: []` and a primary email.
  - `apps/mobile/lib/demo/fixtures.ts`, typed fixture builders for each query in the tRPC list below. It exports `demoResponse(path: string, input: unknown, today: DateOnly): unknown`.
  - `apps/mobile/lib/demo/link.ts`, which exports `demoLink(): TRPCLink<AppRouter>`.
    - Queries resolve with `demoResponse`.
    - Mutations resolve with a minimal success value.
    - An unknown query path errors with `Demo mode has no fixture for <path>`.
  - Tests: `apps/mobile/lib/demo/fixtures.test.ts` and `apps/mobile/lib/demo/link.test.ts`.
- Modify:
  - `apps/mobile/metro.config.js`: when `process.env.EXPO_PUBLIC_DEMO === "1"`, resolve `@clerk/clerk-expo` to `lib/demo/clerk.tsx`.
  - `apps/mobile/lib/trpc.ts`: `getTRPCClient` uses `[demoLink()]` when `process.env.EXPO_PUBLIC_DEMO === "1"`.
  - `apps/mobile/scripts/lib/releaseEnv.ts` and `releaseEnv.test.js`: add the demo problem.
  - `apps/mobile/README.md`: add a short "Demo mode" section.

**Queries to cover:** these are every `useQuery`, `useInfiniteQuery` and `fetch` in apps/mobile today:
- `flocks.getFlocks`, `flocks.getFlock`, `flocks.getFlockBreeds`, `flocks.getFlockLocation`
- `stats.getDailyTotals`, `stats.getRangeExpenses`, `stats.getBreedRates`, `stats.getMonthSummary`
- `auth.getUser`, `auth.getUserUnreadNotifications`, `auth.getUserNotifications`
- `onboarding.getState`
- `logs.getFlockLogPage`, `expenses.getFlockExpensePage`

Read each procedure in `apps/web/src/server/trpc/router/` and its service, so fixture values mean what the real ones mean: units, date formats, and the sort order.

- [ ] **Step 1: Write the failing tests**
  - `releaseEnvProblems({ ...validEnv, EXPO_PUBLIC_DEMO: "1" })` includes a problem mentioning `EXPO_PUBLIC_DEMO`, and `EXPO_PUBLIC_DEMO: ""` adds none.
  - Every listed query path gets a non-undefined `demoResponse` for a realistic input.
  - `getDailyTotals` for the 7 days ending `today` has 7 entries with a total of 0 or more, and today's entry is above 0.
  - `getMonthSummary` for the most recent complete June (computed from `today`) reports a total above the January before it.
  - The same inputs give identical outputs on repeated calls (deterministic).
  - In `link.test.ts`, an unknown path rejects with `Demo mode has no fixture for x.y`, and a mutation resolves.
- [ ] **Step 2:** Run `cd apps/mobile && bun test lib/demo scripts/lib/releaseEnv.test.js`. Expect FAIL.
- [ ] **Step 3:** Implement. Fixture types use `inferRouterOutputs<AppRouter>[...]` so `tsc` checks the shapes.
- [ ] **Step 4:** Run the same tests and `cd apps/mobile && bunx tsc --noEmit`. Expect PASS, clean.
- [ ] **Step 5:** Commit `feat(mobile): demo mode with built-in sample data for screenshots`.

### Task 2: Capture and render tooling

**Files:**
- Create under `apps/mobile/screenshots/`:
  - `README.md`: how to run, the needed simulators, and the output paths.
  - `capture.sh`, which:
    - boots "iPhone 17 Pro Max" and "iPad Pro 13-inch (M5)", or the closest 6.9" and 13" devices present (it lists them and fails clearly if none);
    - sets the status bar override and light appearance;
    - builds and installs a Debug app with `EXPO_PUBLIC_DEMO=1` (`expo run:ios --device <udid>`, reusing the build for the second device where possible);
    - runs the Maestro flows;
    - writes `screenshots/raw/{iphone,ipad}/NN-name.png`;
  - uses dedicated simulators it creates fresh each run (`xcrun simctl create "FlockNerd Shots iPhone" …`) and deletes afterwards, never the user's own simulators. A fresh device has no SecureStore deletion marker and no saved appearance, so the app starts signed in (stub) and in light mode;
  - computes the most recent complete June (`YYYY-06`) and passes it to the flows as a Maestro env value for shot 4.
  - `flows/iphone.yaml` and `flows/ipad.yaml`: Maestro flows that open each route through `flocknerd://` deep links, wait for a stable element, and `takeScreenshot`. History (`history.tsx` starts on the "all" filter and reads no route param) gets a tap on its "Expenses" filter and a wait for an expense row before shot 6.
  - `captions.ts`: the caption table above as data. Exports `SHOTS: { id: string; device: ("iphone"|"ipad")[]; headline: string; sub: string }[]`.
  - `template.html`: the layout.
    - Caption block at the top, about 22% of the height.
    - The raw screenshot below it, scaled to about 86% of the width, with 64 px rounded corners (iPad 40 px) and a soft shadow, bleeding off the bottom edge.
    - Fonts loaded from the app's own font files in `node_modules/@expo-google-fonts/...`.
  - `render.ts`: Playwright renders each shot at the exact store size into `screenshots/out/{iphone,ipad}/NN-name.png`. It checks the output dimensions.
  - `captions.test.ts`: each caption fits the line rules, IDs are unique, and every shot has both devices except shot 2 (iPhone only unless the iPad check passes).
- `.gitignore`: ignore `apps/mobile/screenshots/raw/` and `apps/mobile/screenshots/out/`.

- [ ] **Step 1:** Write `captions.test.ts` and run it. Expect FAIL.
- [ ] **Step 2:** Implement `captions.ts`, `template.html` and `render.ts`. Render from a placeholder raw PNG to check the layout.
- [ ] **Step 3:** Implement `capture.sh` and the flows. Running them needs a working Simulator. If `xcrun simctl list` hangs, say so in the report; don't work around it.
- [ ] **Step 4:** Run `bun test apps/mobile/screenshots/captions.test.ts`. Expect PASS.
- [ ] **Step 5:** Commit `feat(mobile): App Store screenshot capture and render scripts`.

### Task 3 (controller, not committed): capture, check and upload

- Run `capture.sh`, then `render.ts`.
- Look at every output for errors, empty states, toasts and stray dev overlays.
- Upload to App Store Connect version 1.0 en-US through the API:
  - Create an `appScreenshotSet` per display type.
  - Create an `appScreenshot` reservation per file.
  - PUT the file to the upload operations.
  - PATCH with `uploaded: true` and the MD5 checksum.
- Check that `assetDeliveryState` reaches `COMPLETE`.
