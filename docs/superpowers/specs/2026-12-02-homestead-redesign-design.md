# Homestead redesign: design

Date: 2026-12-02
Source of truth for screens and rules: `docs/redesign/HANDOFF.md` and the mockups under `docs/redesign/mockups/`. This document records the decisions made on top of the handoff and how the work is sequenced. Where this document is silent, follow the handoff.

## Intent

The FlockNerd mobile app is a screen-for-screen port of the web app. The daily job (log today's eggs, tick off chores) is buried behind a flock list. The redesign makes that job the first thing on screen (a Today tab), applies the "Homestead" visual direction (existing palette, Bricolage Grotesque + Instrument Sans, cards without shadows, no emoji), fixes half-broken dark mode, and fixes the wrong-flock logging bug. The web app and iPad then get the same look, laid out for width.

## Goals

- Mobile steps 1–4 of the handoff: theme + fonts + shared components; current-flock context, Today, Add sheet (expenses); Trends and History replacing Logs and Expenses; Flock, Monthly summary, Notifications, Settings.
- Web redesign as separate PRs after mobile step 4, using the wide mockups for all eleven screens (`docs/redesign/mockups/wide/`), in light and dark.
- The same wide layouts on the Expo app for iPad (landscape, ~1194–1366 pt), after the web PRs.
- Then mobile steps 5–7 (server procedures, chore form, log editing, mark-all-read; Sign in with Apple, onboarding, account deletion; offline queue, push reminders, icon wiring, EAS).
- Light and dark themes both readable (4.5:1 body text), 44 pt touch targets, VoiceOver labels, works at 320 pt and large text.

## Non-goals

- Marketing site and blog under `apps/web/src/app/(site)`; breeding planner.
- Home Screen widget, Siri shortcuts.
- The "Note" segment in the Add sheet (no notes model).
- Wide (sidebar) layout for the Expo app on iPad during mobile steps 1–4 (it comes after the web PRs; see Claude's calls).

## Anti-goals

- Hard-coding any sample data from the mockups (flock names, breeds, counts, dollar amounts).
- Losing an egg log: the entry must not disappear before the server confirms.
- Logging to a flock the user didn't choose.
- Any AI attribution in commits, PR bodies, code or comments. Commits go out as Josh.
- Pushing to or committing on `main`, merging, deploying, or adding CI workflows.
- Running a DB migration without Josh's explicit approval (push reminders need one).

## Constraints

- Expo SDK 54, Expo Router 6, React 19, RN 0.81, tRPC v11 / react-query v5 (no `onSuccess` on `useQuery`).
- `bun` for everything.
- StyleSheet only. Remove NativeWind (installed, unused).
- Dates stored and compared in UTC; "today" is passed from the client.
- Server code keeps the repository → service → router layering.
- Mobile can only call tRPC, not web server actions.
- The mockups do not render in a browser; read them as markup specs (inline styles carry every value).

## Approaches considered (tokens)

1. **Tokens move to `packages/shared` in step 1** — chosen. One source for colours/radii/spacing; mobile reads via `useTheme()`, web `tailwind.config.cjs` imports the same file in the web phase. Small upfront cost: tokens must be plain values; font family names stay per platform.
2. Keep tokens in `apps/mobile/constants/theme.ts`, copy into Tailwind later — simpler now, two palettes to keep in sync while the dark palette is still being tuned.
3. NativeWind on mobile for shared class vocabulary — rejected; handoff says StyleSheet and remove NativeWind.

Josh picked 1.

## Decisions

### Decided by Josh

- **Order:** mobile steps 1–4 → web PRs → mobile steps 5–7. Stop for approval at the push-reminder migration.
- **Tokens** live in `packages/shared` (approach 1).
- **History shows the current flock only**, like Today and Trends. Logs come from `logs.getLogsByFlock`; expenses need a new read-only `expenses.getExpensesByFlock` (the repository already filters by flock). The month strip is for the current flock.

### Claude Design defaults (Josh hasn't answered; used as-is, flagged in each PR)

- Phone-width web switches to the mobile structure (floating tab bar, single column) rather than stacking the sidebar.
- Marketing site and blog out of scope.
- Wide-layout dark mode was not drawn; per the updated handoff, apply the `dark` palette the same way as the mobile dark mockups (web gets a System / Light / Dark setting using Tailwind's existing `darkMode: ["class"]`).
- (Superseded 2026-12-02: the handoff now draws all eleven screens wide, so the earlier "centred 640 px column" default no longer applies.)

### Claude's calls (correctable)

- **Branching and PRs.** Each numbered step is its own branch, stacked: step 1 is `redesign/homestead-mobile` itself (docs commits + step 1) with a PR into `main`; step 2 is `redesign/mobile-2-today` based on step 1's branch, its PR's base set to step 1's branch, and so on. When a lower PR merges, the next one is rebased and retargeted to `main`. Web PRs follow the same pattern after mobile step 4: `redesign/web-1-shell` (tokens in Tailwind, fonts, sidebar shell incl. Notifications/Settings highlight, routes and redirects, light/dark), `redesign/web-2-screens` (Today, Trends, History, and the Add expense / Add chore 480 px dialogs), `redesign/web-3-rest` (Flock, Monthly summary, Notifications, Settings), `redesign/web-4-auth` (Sign in brand-panel layout and the 920 px onboarding template; no sidebar). Then `redesign/ipad-wide` brings the same layouts to the Expo app on iPad, with Add as a form sheet. Never commit `logs/*.json` (hook output).
- **Testing.** The mobile app has no working test runner. Logic that can be wrong gets pulled into plain TS modules and tested with `bun test`, run per file: current-flock resolution, daily target / % of target / lay rate / per dozen, Today pre-fill (7-day average → yesterday → 0), 7-day bar series, History merge + week grouping + filters, month strip totals. Shared-package logic lives in `packages/shared` with tests next to it; mobile-only logic in `apps/mobile/lib/` with `*.test.ts`. Screens are checked by `tsc --noEmit` in `apps/mobile` and, where a simulator is available, a screenshot compared against the mockup at 390 pt. Web: `cd apps/web && bun run build` plus targeted tests for any new pure logic. No full-suite runs.
- **Charts** hand-built from Views (as `ProductionChart` is today); no new chart library on mobile. Web keeps Chart.js, restyled.
- **Components** in `apps/mobile/components/ui/`: `Card`, `Row`, `StatStrip`, `SegmentedControl`, `PrimaryButton`, `FloatingTabBar`, `Sheet` (wrapping `@gorhom/bottom-sheet`), `IconButton`, `Chip`. Icons: `lucide-react-native` if it installs cleanly with `react-native-svg` on SDK 54, otherwise Ionicons outline from `@expo/vector-icons`. FontAwesome and SpaceMono removed.
- **Theme.** `packages/shared/src/theme.ts` exports `palette`, `radius`, `space`, `size`, and a font *role* map (display, displaySemi, body, bodyMedium, bodySemi). `apps/mobile/constants/theme.ts` becomes a thin file that maps roles to Expo font export names and builds `type`. `useTheme()` returns `{ colors, type, radius, space, size, scheme }` from `useColorScheme()`. Appearance setting in Settings: System / Light / Dark, stored with `expo-secure-store`, overriding the system scheme.
- **Current flock** context in `apps/mobile/providers/CurrentFlockProvider.tsx`: `defaultFlock` → only flock → first. Switching flocks in the switcher sheet changes the context only; "Make default" in Settings calls `auth.setDefaultFlock`. Users with zero flocks see the existing `AddFlockModal` flow restyled until onboarding lands in step 6.
- **Today pre-fill** comes from `stats.getStats` over the last 7 days. "Today already has logs" is the sum of today's logs from that same query.
- **Add sheet in step 2** has Expense only (Chore arrives in step 5 with `tasks.createTask`). The segmented control is built in step 2 but shows a single segment until step 5. Egg logging lives on Today, not in the sheet.
- **History** paginates `logs.getLogsByFlock` and `expenses.getExpensesByFlock` for the current flock and merges client-side; loads further pages on scroll until both sources are older than the oldest visible row. Edit on an egg log is hidden until `logs.updateLog` exists (step 5); delete works from step 3.
- **Old screens** (`logs.tsx`, `expenses.tsx`, tabs `settings.tsx`, the flock-list `index.tsx`, `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart`, `Colors.ts`, `_deprecated_tabs/`, template leftovers) are deleted in the step that replaces them.
- **iPad** during steps 1–4: phone layout in a centred column (max ~640 pt). The wide iPad layout (`mockups/wide/`) follows the web PRs as its own PR, so the layout decisions are settled once on web first. Screens in steps 1–4 keep data fetching and logic out of layout components so the iPad PR mostly adds wide layouts rather than rewriting screens.
- **Web phone width:** below ~780 px the web app renders the mobile structure (bottom floating tab bar, single column); the sidebar shows at ≥ 780 px.
- **Web routes:** `/app` = Today, `/app/trends`, `/app/history`; `/app/logs` and `/app/expenses` redirect (308) to `/app/history`. `/app/flocks/[flockId]` stays. Web current flock follows the same resolution rule, held in the URL-independent client context plus the user's default.

- **Read-only server additions come with the step that needs them.** Existing stats procedures can't serve the redesign as-is: `stats.getExpenseStats` works only in whole months, `stats.getBreedStats` is fixed to the current week, and nothing returns the History month strip. Steps 2–4 may add or extend *read-only* tRPC procedures (no schema change, no migration) through repository → service → router, inside that step's PR. Existing procedures are extended only with optional, backwards-compatible inputs (for example an optional `from`/`to` range on `getBreedStats` and `getExpenseStats`) so the current web app keeps working unchanged. Write procedures stay in step 5.
- **Expense edit.** `expenses.updateExpense` is added in step 5 next to `logs.updateLog`; until then History rows offer delete only, and the Add sheet's expense form gains an edit mode in step 5.
- **Mobile onboarding (step 6)** gets tRPC procedures mirroring `apps/web/src/actions/onboarding.actions.ts` (same services, same `onboardingCurrentStep` / `onboardingContext` / `onboardingCompletedAt` fields). The phone shows onboarding only to a user with no flocks and no `onboardingCompletedAt`; existing users with flocks are never sent into it.

## Left to the builder

- Exact component props and file split within the structure above.
- Number-pad implementation for the hero count (a sheet with a keypad is fine).
- Undo-toast mechanics for completing chores (a few seconds, then commit, or commit immediately and undo by re-opening the task; pick whichever the existing `tasks` procedures support without server changes).
- How History decides "visible window is covered" for pagination.
- Whether `type` scales with Dynamic Type via `allowFontScaling` defaults or explicit caps on the hero number.

## Done for each step

Per the handoff: web `bun run build` passes; mobile type-checks; new screens match the mockup at 390 pt and work at 320 pt and with large text; light and dark readable; VoiceOver labels on every control and the egg count announces changes. Each PR body lists which Claude Design defaults and Claude's calls it relies on, for Josh to confirm on a device.
