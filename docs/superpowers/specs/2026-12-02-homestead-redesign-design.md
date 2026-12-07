# Homestead redesign: design

> **Status (2026-12-07): partly done.** Screen rules below still apply. Steps 1–6, the web PRs, and the iPad layouts are on `main`. Step 7 is not, except the iOS icon. Live status: [docs/ROADMAP.md](../../ROADMAP.md).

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
- Dates stored and compared in UTC; "today" is passed from the client. Today the code does not enforce this everywhere (see "Dates" under Claude's calls); new and reused paths are brought in line as they are touched.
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
- **History shows the current flock only**, like Today and Trends. It reads through new current-flock page procedures (see History under Claude's calls). The month strip is for the current flock.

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
- **Dates.** `EggLog.date` and `Expense.date` are Postgres `date` columns (date-only strings). The wire contract for every new or touched procedure is a `YYYY-MM-DD` string for calendar days. The client computes "today" as its local calendar date and sends it; the server never derives "today" from its own clock or from `range.to`. Ranges in *new* procedures are `[from, to)` with exclusive upper bounds, compared as date strings. Existing procedures keep their current inclusive inputs and behaviour unchanged for the web app; the redesign never changes an existing procedure's range semantics, it adds new procedures instead (see Read-only server additions). `logs.createLog` and `expenses.createExpense` both format a `Date` with the server's local zone, which can shift an evening entry to the next day; step 2 extends both inputs to also accept a validated `YYYY-MM-DD` string, stored as-is (legacy `Date` input keeps working), and the mobile forms send strings. Mobile never parses date-only strings with `new Date("YYYY-MM-DD")` (that is UTC midnight and shifts west of UTC); a small shared `date-only` helper in `packages/shared` does the conversions. Tests for it run under at least two `TZ` values (e.g. `America/Los_Angeles`, `Pacific/Auckland`).
- **Daily aggregation.** All egg stats are computed from per-day totals (sum of every log row for that flock and day), never from individual rows. Definitions:
  - *Average a day* over a range = total eggs in the range / number of calendar days in the range (days with no log count as 0).
  - *Days logged* = distinct dates with at least one log.
  - *Best day* = the date with the highest daily total.
  - *Eggs a day by breed* = eggs attributed to that breed in the range / days in the range. Eggs with no breed show as an "Unattributed" row, never dropped.
  - *Today pre-fill* = average over the 7 complete days before today (today excluded), rounded; if that is 0 because nothing was logged in those days, yesterday's total; else 0.
  - Monthly summary data for the redesign comes from a new `stats.getMonthSummary({ flockId, month: 'YYYY-MM' })` using `[first of month, first of next month)`, returning `totalEggs`, `avgPerDay`, `daysLogged`, `bestDay {date,total}`, `daily[]`, `breedTotals[]`, `expensesByCategory[]`, `perDozen`. Input also takes the client's `today`; months after today's month are rejected; for the current month every read uses `[first of month, today + 1)` and the average and days logged count the days through today. Output also carries `month`, `days`, `daysInMonth`, `totalSpent`. The existing `stats.getFlockSummary` is left untouched until web-3 moves the web screen to the new procedure.
- **Today data** comes from a read of the last 8 days of daily totals for the current flock (7 complete days + today). "Today already has logs" is today's total from that read.
- **Add sheet in step 2** has Expense only (Chore arrives in step 5 with `tasks.createTask`). The segmented control is built in step 2 but shows a single segment until step 5. Egg logging lives on Today, not in the sheet.
- **Egg log details (flag for Josh).** The old `LogEggsModal` let you pick a past date, a breed and notes; the Today hero only does today's count. To keep those, Today gets a quiet "Add details" text link under the Log button that opens a sheet with the count (pre-filled from the hero), date (default today), breed chips (optional) and notes, styled like the Add sheet, with the same single yellow Log button. This is a per-log note field, not the excluded standalone "Note" segment.
- **Chores on Today.** "Completed today" needs a completion time, and the existing completion only writes `completed: true` (the `completedAt` column exists but is never set). Step 2 changes the existing `tasks.markComplete` path to also set `completedAt` (no schema change, so this is a permitted correction to an existing write, not a new write procedure). Tasks completed before this change have no `completedAt` and simply don't appear as "completed today". Undo uses a delayed commit: ticking a chore shows it done with an undo toast for 4 seconds, and the mutation fires only when the toast expires or the screen unmounts. This avoids reversing the next recurring task the service creates on completion.
- **History** uses two new read-only procedures shaped for `useInfiniteQuery`: `logs.getFlockLogPage` and `expenses.getFlockExpensePage`, each taking `{ flockId, cursor?: number }` where `cursor` is a zero-based page index (default 0), page size 25, ordered by `date desc, id desc` for a stable order, returning `{ items, nextCursor: number | null }` (`null` when exhausted). The existing `getLogsByFlock` / `getLogs` stay as they are for the web app; the client calls only the two new procedures. One total order across both sources: key = (`date` desc, source rank asc with eggs = 0 and expenses = 1, `id` desc); each procedure's `date desc, id desc` order is that key restricted to its source. The client does a k-way merge: a loaded row is shown only if, for every source that is not exhausted, that source's last loaded row sorts at or after it under the full key (a same-day row from the other source can then never arrive above it). When the end of the shown list is reached, or when nothing new became showable, fetch the next page of the source whose last loaded row sorts earliest (the one limiting coverage), and repeat automatically until something shows or both are exhausted. The merge is a pure function with tests, including more than 25 entries on one day in each source. After a create, edit or delete, both queries are invalidated. Edit on an egg log is hidden until `logs.updateLog` exists (step 5); delete works from step 3.
- **Old screens** (`logs.tsx`, `expenses.tsx`, tabs `settings.tsx`, the flock-list `index.tsx`, `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart`, `Colors.ts`, `_deprecated_tabs/`, template leftovers) are deleted in the step that replaces them.
- **iPad** during steps 1–4: phone layout in a centred column (max ~640 pt). The wide iPad layout (`mockups/wide/`) follows the web PRs as its own PR, so the layout decisions are settled once on web first. Screens in steps 1–4 keep data fetching and logic out of layout components so the iPad PR mostly adds wide layouts rather than rewriting screens.
- **Web phone width:** below ~780 px the web app renders the mobile structure (bottom floating tab bar, single column); the sidebar shows at ≥ 780 px.
- **Web routes:** `/app` = Today, `/app/trends`, `/app/history`; `/app/logs` and `/app/expenses` redirect (308) to `/app/history`. `/app/flocks/[flockId]` stays. Web current flock follows the same resolution rule, held in the URL-independent client context plus the user's default.

- **Read-only server additions come with the step that needs them.** Existing stats procedures can't serve the redesign as-is: `stats.getExpenseStats` works only in whole months, `stats.getBreedStats` is fixed to the current week, and nothing returns the History month strip. Steps 2–4 may add new *read-only* tRPC procedures (the only write-path exceptions are the `createLog` / `createExpense` date-string input and setting `completedAt`, all above) (no schema change, no migration) through repository → service → router, inside that step's PR. Existing read procedures are not changed; the redesign's reads are new procedures (e.g. `stats.getDailyTotals({ flockId, from, to })`, `stats.getBreedRates`, `stats.getRangeExpenses`, `stats.getMonthSummary`) with date-string `[from, to)` ranges, so the current web app keeps working unchanged. Write procedures stay in step 5.
- **Delete ownership (step 3, security exception to the write freeze).** `logs.deleteLog` / `expenses.deleteExpense` delete only an entry whose flock belongs to the server-resolved user, else `NOT_FOUND`; inputs unchanged; the web delete actions pass the current user.
- **Ownership checks (step 4, security exception to the write freeze).** `flocks.getFlock`, `flocks.updateFlock`, `breeds.createBreed` / `updateBreed` / `deleteBreed`, `tasks.markComplete` / `updateTask` / `deleteTask`, `auth.setDefaultFlock` and `auth.markNotificationasRead` act only on the server-resolved user's own rows, else `NOT_FOUND`; `updateBreed` cannot move a breed to another flock; `auth.getUser` returns only the caller. Inputs unchanged; the web actions pass the current user.
- **Expense edit.** `expenses.updateExpense` is added in step 5 next to `logs.updateLog`; until then History rows offer delete only, and the Add sheet's expense form gains an edit mode in step 5.
- **Mobile onboarding (step 6)** gets tRPC procedures mirroring `apps/web/src/actions/onboarding.actions.ts` (same services, same `onboardingStartedAt` / `onboardingCurrentStep` / `onboardingContext` / `onboardingCompletedAt` fields). The phone shows onboarding when `onboardingCompletedAt` is empty and either the user has no flocks or `onboardingStartedAt` is set (an onboarding in progress, which resumes at `onboardingCurrentStep` even though step 2 has already created a flock). Established users (flocks, never started onboarding) are never sent into it.
- **Recurrence (in `web-2-screens`, before the first new chore form ships).** One canonical contract: no recurrence is stored as `""`; the form's "Never" chip maps to `""`, and the service also treats `"never"` as non-recurring. `yearly` is implemented in the task service (next due date + 1 year) with a test, since `recurrenceOptions` offers it and today it would re-create the task on the same date.
- **Breed photo upload (moved from step 4 to step 5, flag for Josh).** The mobile picker stores a local file URI as `imageUrl`, which no one else can load; the web uploads to Firebase Storage. A real upload needs a new write path, so it moves to step 5: an authenticated tRPC procedure returns a short-lived signed upload URL for the existing Firebase Storage bucket, the app uploads the bytes, then saves the resulting download URL through `breeds.updateBreed`. Step 4 shows existing breed photos and hides the photo picker.
- **Web shell path.** The handoff names `apps/web/src/layouts/AppLayout.tsx`, but the live shell is `apps/web/src/app/app/AppLayout.tsx`, used by `apps/web/src/app/app/layout.tsx`. Work there and keep its auth and onboarding guards.
- **What each intermediate PR must and must not do.** Every PR is usable on its own: `/app/logs` and `/app/expenses` redirect only in `web-2-screens`, when History exists (not in `web-1-shell`). On the web, Add chore uses the existing server action, so it works from `web-2`. `ipad-wide` lands before mobile step 5, so on iPad the Add dialog shows Expense only and the egg-log edit action stays hidden, exactly as on the phone at that point; step 5 enables them on both. `ipad-wide` is accepted against the wide mockups minus those step-5 controls.
- **iPad orientation.** `app.json` locks `"orientation": "portrait"`. `ipad-wide` changes it to `"default"` (phones stay effectively portrait via the iPhone layout; if rotation on iPhone looks wrong, lock iPhone to portrait with `expo-screen-orientation`), and chooses layout by window width, not device: below ~780 pt (portrait iPad, Split View, Slide Over) the phone structure in a centred column, at or above it the sidebar layout. Verified with a native iPad simulator build in both orientations and in Split View.

## Left to the builder

- Exact component props and file split within the structure above.
- Number-pad implementation for the hero count (a sheet with a keypad is fine).
- Whether `type` scales with Dynamic Type via `allowFontScaling` defaults or explicit caps on the hero number.

## Done for each step

Per the handoff: web `bun run build` passes; mobile type-checks; new screens match the mockup at 390 pt and work at 320 pt and with large text; light and dark readable; VoiceOver labels on every control and the egg count announces changes. Each PR body lists which Claude Design defaults and Claude's calls it relies on, for Josh to confirm on a device.
