# FlockNerd — iPhone / iPad app

Expo (SDK 54) + expo-router + Clerk + tRPC. Part of the repo's Bun workspace; the
app imports only the **type** of the web app's tRPC router (`@flocknerd/api`).

## Run it

```bash
bun install          # at the repo root
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_… \
EXPO_PUBLIC_API_URL=http://localhost:3002 \
bun run ios          # in apps/mobile
```

| Variable | What |
|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | The Clerk instance to sign in to. Use the dev key with a local API, the live key with production. |
| `EXPO_PUBLIC_API_URL` | Where `/api/trpc` lives. Falls back to `http://localhost:3002` when unset, so a store build must set it. |

The publishable key and the API must belong to the same Clerk instance: the API
verifies the session token with its own `CLERK_SECRET_KEY`.

## Demo mode

For App Store screenshots on the Simulator: the app runs signed in as a sample
user ("Sam Rivera") with one sample flock ("Hillside Flock", ZIP 17201) and
430 days of egg logs, expenses and chores, with no Clerk and no network.

```bash
EXPO_PUBLIC_DEMO=1 bun run ios   # in apps/mobile
```

With `EXPO_PUBLIC_DEMO=1`, Metro swaps `@clerk/clerk-expo` for
`lib/demo/clerk.tsx` and `lib/trpc.ts` answers every query from
`lib/demo/fixtures.ts`. "Today" is pinned to the most recent May 15
(`lib/demo/today.ts`) so the flock reads healthy whatever the date; screens
and fixtures both use it. Writes succeed and
change nothing. A query with no fixture fails with
`Demo mode has no fixture for <path>`: add one to `fixtures.ts`.
Every `scripts/build-ios.sh` build (Diawi or `--app-store`) refuses to start while `EXPO_PUBLIC_DEMO` is
set, whether in the shell or a `.env*` file. Release bundles carry no demo code: `lib/trpc.ts` and
`hooks/useToday.ts` require it only inside the demo gate.

## iOS builds

Built on this Mac with Xcode, the same way as Homeschool Flow and Framelatch
(`scripts/build-ios.sh`, not EAS). Every build bundles the JavaScript in (no
Metro) and talks to production: the script sets the live Clerk publishable key
and `https://flocknerd.com` unless the shell already sets them.

```sh
bun run mobile:build:ios                          # development IPA → Diawi link
bun run mobile:build:ios -- --app-store           # TestFlight IPA in ios/build/export-appstore
bun run mobile:build:ios -- --app-store --upload  # TestFlight build sent to App Store Connect
```

The script runs `expo prebuild --clean`, `pod install` and `xcodebuild archive`
(automatic signing, team `Z499G7FHGQ` from `app.json`). Every build first checks
that demo mode is off (`scripts/check-release-env.ts --demo-only`). `--app-store`
instead checks the whole env (`scripts/check-release-env.ts`: a `pk_live_` Clerk key and the
production API, demo mode off, values never printed), checks the archived bundle carries the
live key, and exports with `ExportOptions-AppStore.plist`. `--upload` exports
with `destination: upload`, so Xcode sends the build to App Store Connect
itself. Without `--upload`, upload the `.ipa` with Xcode Organizer or
Transporter.

#### Signing and upload

The script passes the App Store Connect API key to `xcodebuild` when it's on
this Mac, so builds don't depend on Xcode's Apple ID sign-in (which goes stale
and fails with "Failed to Use Accounts"). Without the key it falls back to that
sign-in.

- **API key:** the team key shared with Homeschool Flow, Key ID `VSS59V8WHP`,
  Issuer ID `68e67b9f-44c4-4a61-bb98-569cb09bc45e`, file
  `~/.appstoreconnect/private_keys/AuthKey_VSS59V8WHP.p8` (never in the repo).
  Override with `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_PATH`.
- **App Store signing is manual:** the "Apple Distribution: Josh Newton
  (Z499G7FHGQ)" certificate in the login keychain (the same one Homeschool Flow
  uses) and an `IOS_APP_STORE` profile named `FlockNerd App Store (API)` for
  `com.flocknerd.app`. The API key alone can't sign: Apple refuses cloud
  signing for API keys ("Cloud signing permission error").
- **Making the profile (once, and on renewal):** create an `IOS_APP_STORE`
  profile with that exact name for the `com.flocknerd.app` App ID and the
  Apple Distribution certificate through the API (`POST /v1/profiles`) or the
  developer portal, and install it in
  `~/Library/MobileDevice/Provisioning Profiles/`. Add a new capability to the
  App ID (Sign in with Apple, push), and the profile must be made again to
  carry it.

Each `--app-store` build gets a new build number by itself (UTC
`YYYYMMDD.HHMMSS`, printed by the script and checked in the archive), so
there's nothing to bump. `expo.version` is the marketing version.

One-time setup:

- **Xcode signed in** to the Apple Developer account for team `Z499G7FHGQ`
  (Xcode → Settings → Accounts), or the API key above. `-allowProvisioningUpdates`
  lets Xcode create the development certificates and profiles.
- **App record in App Store Connect** for bundle ID `com.flocknerd.app`
  (My Apps → + → New App), needed before the first `--upload`.
- **Diawi builds only:** `DIAWI_TOKEN` in the shell or `apps/mobile/.env.local`,
  and the iPhone's UDID registered on the team.

## Tests

```sh
bun run test         # in apps/mobile: build-number and release-env checks
```
