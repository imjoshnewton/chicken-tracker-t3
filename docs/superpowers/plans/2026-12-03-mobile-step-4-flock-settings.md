# Mobile step 4: Flock, Monthly summary, Notifications, Settings — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old Flock, Notifications and Settings screens with the Homestead versions, add the Monthly summary, move Settings out of the tabs, and close the ownership gaps in the existing procedures these screens call.

**Architecture:** One new read-only procedure, `stats.getMonthSummary`, goes through repository → service → router with an ownership check, its maths in a pure tested module. The existing procedures the step-4 screens call (`flocks.getFlock`, `flocks.updateFlock`, `breeds.*`, `tasks.*`, `auth.getUser`, `auth.setDefaultFlock`, `auth.markNotificationasRead`) gain ownership checks, recorded in the spec as a security exception like step 3's deletes. Screen logic (breed rows, recurring chores, summary view, share text, notification grouping and links, settings labels) lives in pure `apps/mobile/lib/*` modules with `bun test`; screens are thin and reuse the kit. Every mutation refreshes through the shared helpers in `lib/refresh.ts`.

**Tech Stack:** Expo SDK 54, Expo Router 6, RN 0.81, React 19.1, tRPC v11 / react-query v5, `expo-image`, RN `Share`, `expo-constants`, `@clerk/clerk-expo`, `@gorhom/bottom-sheet` (kit `Sheet`), date-fns 4; web: Next.js 16, tRPC v11, Drizzle on Postgres.

**Spec:** `docs/superpowers/specs/2026-12-02-homestead-redesign-design.md` (binding), `docs/redesign/HANDOFF.md` (Flock, Monthly summary, Notifications and Settings, Navigation, Design rules, Calculations), mockups `docs/redesign/mockups/Flock.html`, `Summary.html`, `Notifications.html`, `Settings.html` and their `dark/` versions (markup specs; inline styles carry every value). `wide/` is for the web and iPad PRs, not this step.

**Branch:** `redesign/mobile-4-flock-settings`, based on `redesign/mobile-3-trends-history`. Work only in the worktree `chicken-tracker-t3-worktrees/flock-nerd-merge`. PR base = `main` (steps 1–3 merge first; see Task 15).

## Claude's calls (for Josh to confirm; repeated in the PR body)

- **Tab bar after this step:** Today, Trends, History (three tabs, inactive labels shown, per `tabLayoutFor`). Settings becomes the pushed screen `app/(app)/settings.tsx`, opened from Today's avatar button. The old `(tabs)/settings.tsx` becomes a `<Redirect>` stub with `href: null`; Josh deletes it before merging (Task 13 records the command).
- **Retired, not deleted by the agent (hook blocks `rm`):** `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart` lose their last importer (the old Flock screen) in Task 9; Josh deletes them with the settings stub. `constants/Colors.ts` stays: the auth screens still use it until step 6.
- **Steps 5–7 controls are hidden, not shown disabled:** "Mark all read" (needs a new write procedure, step 5), "Add chore" on the Flock screen (chore form, step 5), the Reminders section in Settings (push reminders and their migration, step 7), "Delete account" (step 6), the breed and flock photo pickers (upload, step 5). Existing photos still show.
- **Privacy policy row** renders only when `PRIVACY_POLICY_URL` (in `lib/settings.ts`) is non-null. No privacy page exists in `apps/web` today, so it is `null` and the row is hidden; the PR asks Josh for the URL (needed before the App Store, with account deletion in step 6).
- **`stats.getMonthSummary` input adds `today`** (spec: the client sends "today"): `{ flockId, month: "YYYY-MM", today: "YYYY-MM-DD" }`, reading `[first of month, first of next month)`. Months after today's month are rejected by input validation. For the current month the average and "days logged … of N" count the days through today (so a month in progress is not diluted by days that haven't happened); for past months, every day of the month. Output adds `month`, `days`, `daysInMonth` and `totalSpent` to the spec's fields. Task 2 records this in the spec.
- **Ownership checks (security exception to the write freeze, recorded in the spec by Task 3):** `flocks.getFlock`, `flocks.updateFlock`, `breeds.createBreed` / `updateBreed` / `deleteBreed`, `tasks.markComplete` / `updateTask` / `deleteTask`, `auth.setDefaultFlock`, `auth.markNotificationasRead` act only on the server-resolved user's own rows, else `TRPCError NOT_FOUND`; `updateBreed` also cannot move a breed to another flock; `auth.getUser` with a non-empty `clerkId` that is not the caller's own returns `NOT_FOUND`. Inputs are unchanged; the web server actions pass the current user.
- **Flock screen:** route flock (`[flockId]`), not the current flock. Header: back, flock name, "Edit". Photo only when `imageUrl` is an `http(s)` URL that loads (no dashed placeholder; a local `file://` URI from the old picker or a load error hides the block). Strip: Birds, Breeds, Daily target (non-deleted breeds from `getFlock`). Description under the strip when non-empty. Breed rows: initials avatar (first letters of the first and last word, "RR"; one word → its first two letters) or the breed photo; meta `6 hens · 3.4 eggs a day` with eggs a day from `stats.getBreedRates` over the last 30 days including today (`trendsWindow("30d", today)`); while rates load or fail, the meta is `6 hens` only. Recurring chores: the incomplete tasks whose `recurrence` is not `""`/`"never"`, earliest due first, right label from `recurrenceOptions`; tapping opens the existing `EditTaskModal` (when the chore isn't pending on Today). Summary link: the current calendar month (`December summary`, `20 eggs · $0 spent`). No yellow button on this screen; the old FAB (log eggs, log expense, add breed, edit) is gone: eggs are logged on Today, expenses in the Add sheet, breeds via "Add breed", edit via "Edit".
- **Monthly summary:** route `flocks/[flockId]/summary?month=YYYY-MM` (missing, malformed or future → current month). A month stepper row under the header (`‹ Oct` / `Dec ›`, next hidden on the current month) because the phone mockup has no other way to reach older months. Spending bars are each category's share of the month's spend (Feed $58 of $71 → 82 %), colours cycle `hero.warm`, `warmSoft`. Breed bars reuse `breedRateRows` (Trends' scale, so 3.4 → 76 %), name only, colours cycle `primary`, `chartMid`, `chartSoft`, Unattributed `sage`. Target uses today's non-deleted breeds (breeds have no history). Both Share controls (header icon and the yellow button) open the system share sheet with plain text (copy in Task 5).
- **Notifications:** the latest ten (what `auth.getUserNotifications` returns), grouped Today / Earlier by the local calendar day of their UTC timestamp. Row: title, meta `{when} · {message}` (`h:mm a` today, else `EEE, MMM d`, plus `, yyyy` for another year), unread dot, and the action button (`action`, default "View") only when the link maps to an app route (Task 6). View navigates at once and marks the notification read in the background; the dot stays until the server confirms and the list re-reads. Tapping an unread row without a route marks it read.
- **Settings:** profile card (initial, name, sign-in method), Flock group (Default flock, only with at least one flock), App group (Appearance; Privacy policy when set; Version from `expo-constants`), Sign out (white 52 pt button, confirm alert, clears the query cache before going to sign-in). Choosing a default flock calls `auth.setDefaultFlock`, re-reads `auth.getUser`, then switches the current flock to it (if no save holds the flock lock).
- **Current flock is pinned once resolved:** `CurrentFlockProvider` stores the first resolved flock as the selection, so a later `auth.getUser` refetch (a default changed here or on the web) never moves the current flock under a screen or a save; only the switcher or the Settings default choice does.
- **iPad** stays the phone layout in `ScreenColumn` (max 640 pt).

## Global Constraints

- `bun`/`bunx` only. StyleSheet only. Colours only from `useTheme()` in every new or restyled file. The hex check is `nomatch -rnE "#[0-9A-Fa-f]{3,8}\b" <paths>` run in `apps/mobile`, where `nomatch() { grep "$@"; local s=$?; [ "$s" -eq 1 ]; }` (a missing path makes grep exit 2, which fails the check — intended). The path list grows task by task:
  - Tasks 1–8 (step 3's final list): `components/ui app/dev providers hooks components/sheets components/AddFlockModal.tsx components/today "app/(app)/(tabs)/index.tsx" "app/(app)/(tabs)/_layout.tsx" components/EditTaskModal.tsx components/trends "app/(app)/(tabs)/trends.tsx" components/history "app/(app)/(tabs)/history.tsx" "app/(app)/(tabs)/logs.tsx" "app/(app)/(tabs)/expenses.tsx"`
  - after Task 9: add `components/flock "app/(app)/flocks/[flockId]/index.tsx" "app/(app)/_layout.tsx"`
  - after Task 10: add `components/BreedFormModal.tsx "app/(app)/flocks/[flockId]/edit.tsx"`
  - after Task 11: add `components/summary "app/(app)/flocks/[flockId]/summary.tsx"`
  - after Task 12: add `components/notifications "app/(app)/notifications.tsx"`
  - after Task 13: add `components/settings "app/(app)/settings.tsx" "app/(app)/(tabs)/settings.tsx"`
  Each task's verify step runs the list as it stands after that task. Excluded on purpose: `app/(auth)/*` (step 6), `constants/Colors.ts`, and the retired `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart`.
- "Today" on mobile comes from `useTodayOnFocus()` in every screen (tab or pushed) and `useToday()` in non-screen components (`hooks/useToday.ts`); never a value captured once at mount. Months and ranges are derived from it on render.
- Dates on the wire are `YYYY-MM-DD` strings, months `YYYY-MM`. Mobile never calls `new Date("YYYY-MM-DD")`; it uses the `@flocknerd/shared` date-only helpers (Notification timestamps go through `utcTimestampToDate`). New procedures take `[from, to)` ranges; existing procedures keep their behaviour apart from the recorded ownership checks (Tasks 3–4).
- Every new procedure calls `flocksService.assertFlockOwner(flockId, ctx.session.user.id)` before any repository read; every existing procedure this step touches checks ownership as in Tasks 3–4. Each has service tests with stubbed repositories in the style of `apps/web/src/services/stats.service.test.ts` (`mock.module` for `@lib/db`, `@lib/db/utils`, the repositories, and `./flocks.service`).
- All egg stats come from per-day totals. Average a day = eggs / days counted. Daily target = Σ count × averageProduction over non-deleted breeds. % of target = avg / target. Per dozen = spent / (eggs / 12), "–" with no eggs. Use the existing shared helpers (`dailyTarget`, `percentOfTarget`, `averagePerDay`, `perDozen`, `flockBirds`) and `lib/money.ts` formatters.
- Never show a guessed value while loading: a value whose inputs are loading shows an `ActivityIndicator` (`colors.primary`) or is left out, never 0 or "–". "–" means a real zero denominator. No NaN, Infinity or negative bar widths.
- Every screen has loading (`StateCard loading`), error (`StateCard` "Couldn't load …" + "Try again" → `refetch`), and, where a flock id comes from the route, a not-found state when the error's `data?.code === "NOT_FOUND"` ("This flock isn't available" + "Go back").
- Save discipline for every mutation in this step: capture the target (flock id, breed id, notification id, chosen value) at tap; guard with a synchronous in-flight ref that lives as long as the screen or sheet; flock-scoped saves (breed create/update/delete, flock update) call `beginSave()` from `useCurrentFlock` when the request starts and release it exactly once in a `finally` that covers the request and the refresh after it; nothing disappears or closes before the server confirms; success UI (close, haptic) only after the re-read it depends on, then the rest of the refresh with the lock still held; on error show `showErrorToast("Couldn't save. Try again.")` (deletes: "Couldn't delete. Try again.") and keep everything. Notification reads and the default-flock choice are not flock-scoped saves and don't take `beginSave`.
- Refresh after every mutation through `lib/refresh.ts` (Task 7), never by hand: log and expense saves already call `refreshAfterLog` / `refreshAfterExpense` (their lists gain `stats.getMonthSummary`); breed changes `refreshAfterBreedChange(utils, flockId)`; flock update `refreshAfterFlockChange(utils, flockId)`; default flock `refreshAfterDefaultFlock(utils)`; notification read `refreshAfterNotificationRead(utils)`; sign out `queryClient.clear()`. A cancel is never wider than the invalidate that follows it.
- Sheets render in a portal: a sheet component reads context (`useCurrentFlock`, `useAppearance`, `useToday`, trpc) in its own body and passes plain props to what renders inside `Sheet`.
- Pushed screens (`flocks/[flockId]/index`, `edit`, `summary`, `notifications`, `settings`) set `headerShown: false` in `app/(app)/_layout.tsx` and use `PushedHeader` (Task 8). Layout: `ScrollView` + `ScreenColumn`, padding `24 20` plus the top safe-area inset, gap 12, bottom padding = bottom inset + 24 (no tab bar on pushed screens). Pull to refresh refetches every query on the screen.
- One yellow (`action`) button per screen at most: Summary has "Share summary", Edit flock and the breed form have Save; Flock, Notifications and Settings have none. Cards: surface, 1 px border, radius 20 (Summary hero 24), no shadow. Numbers use `fontVariant: ["tabular-nums"]`. Touch targets ≥ 44 pt (36 pt pills get `hitSlop` 4). Stroke icons only, no emoji.
- Every interactive control has `accessibilityRole` + `accessibilityLabel`; choices expose `accessibilityState.selected`; strips, bar rows and the summary headline are each one accessibility element with a sentence label; unread state is in the row's label.
- No hard-coded sample data from mockups (flock names, breeds, counts, amounts, months, user name).
- Commits as Josh: explicit paths only (never `git add -A`, `git add .`, `git commit -a`); never commit `logs/`, `**/logs/<session-id>/`, `.claude/`, `apps/mobile/ios`, `bun.lockb` (modified in this worktree by installs). No AI mentions or trailers in commits, code or comments. The agent cannot run `rm`/`git rm`; deletions go in the PR for Josh.
- Tests per file or folder, never the full suite. Pure-logic tests run under `TZ=Pacific/Auckland` and `TZ=America/Los_Angeles`. Mobile gate (in `apps/mobile`): `TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib`, `bunx tsc --noEmit` (only the known `components/ExternalLink.tsx` error), the hex check, `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear` (never into the repo). Web gate: the task's `bun test <files>` under both `TZ` values and `bunx tsc --noEmit -p .` in `apps/web` (clean); `bun run build` fails at prerender for lack of a Clerk key in this checkout — environmental, recorded in the PR.

## Review Focus

1. **Month edges and the month in progress.** `getMonthSummary` for the current month must average over the days through today (Dec 3 with 20 eggs → 6.7 a day, "3 of 3"), a past month over all its days, Feb 2028 over 29, December's range must end `2027-01-01`, and a malformed or future `month` (from a notification or a typed link) must fall back to the current month on the phone and be rejected by the server. Pinned in Tasks 1, 2 and 5 under both `TZ` values.
2. **Another user's rows.** Each touched procedure with another user's flock, breed, task or notification id must reject `NOT_FOUND` and write nothing; `updateBreed` with the caller's breed and another flock's id must not move it; `getUser` with someone else's `clerkId` must not return them. Pinned in Tasks 3–4 (service tests that the write was never called, and `.toSQL()` checks where the filter is in SQL).
3. **Notification links.** The summary link the cron writes (`/app/flocks/{id}/summary?month=11&year=2026`) must open that flock's November; a link with a bad month, an external URL, an unknown path or an empty string shows no View button and never navigates somewhere wrong; a link to a flock that was since deleted lands on the not-found state. Pinned in Task 6 and Task 11/9's not-found state.
4. **Default flock and the current flock.** Choosing a default must not switch flocks under a save in flight, a failed `setDefaultFlock` keeps the sheet open with the old default, and a background `getUser` refetch with a different default never moves the current flock. Pinned in Task 6 (`pinSelection`) and Task 7 (`refreshAfterDefaultFlock` re-reads before success).
5. **Editing with the photo pickers hidden.** Saving a breed or the flock must send the existing `imageUrl` unchanged (never `""` or `null` over a photo), and a stored local `file://` URI must render the initials or no photo instead of a broken image. Pinned in Task 5 (`displayableImage`) and Task 10 (the save payload built by a tested function).

---

### Task 1: Shared month helpers and step-4 tokens

**Files:**
- Modify: `packages/shared/src/date-only.ts`, `packages/shared/src/date-only.test.ts`, `packages/shared/src/theme.ts`, `packages/shared/src/theme.test.ts`

**Interfaces:**
- Produces (`@flocknerd/shared`):
  - `type MonthString = string` (`YYYY-MM`); `isMonthString(v: string): boolean` — four-digit year, month `01`–`12`; `monthOfDateOnly(d: DateOnly): MonthString`; `monthStartDateOnly(m: MonthString): DateOnly` (`${m}-01`); `addMonthsToMonth(m: MonthString, n: number): MonthString`; `daysInMonthOf(m: MonthString): number`. All work on the parsed parts, never `new Date("…")`.
  - Palette keys (light / dark): `actionMuted` `#F6EBCB` / `#3D3620` and `onActionMuted` `#6B5416` / `#E9C46A` (third breed avatar); `chartMid` `#5C8A83` / `#5C8A83` and `chartSoft` `#84A8A3` / `#84A8A3` (Summary breed bars 2 and 3); `warmSoft` `#C98F7F` / `#C98F7F` (second spending bar).

- [ ] **Step 1: Write failing tests.** `date-only.test.ts`: `isMonthString("2026-11")` → true; `"2026-13"`, `"2026-00"`, `"26-11"`, `"2026-1"`, `""` → false; `monthOfDateOnly("2026-12-03")` → `"2026-12"`; `monthStartDateOnly("2026-11")` → `"2026-11-01"`; `addMonthsToMonth("2026-12", 1)` → `"2027-01"`, `("2027-01", -1)` → `"2026-12"`, `("2026-03", -14)` → `"2025-01"`; `daysInMonthOf("2028-02")` → 29, `("2026-02")` → 28, `("2026-11")` → 30, `("2026-12")` → 31. `theme.test.ts`: `onActionMuted` on `actionMuted`, `warmText` on `warmMuted` and `primary` on `surfaceMuted` ≥ 4.5 in both schemes (13 pt avatar initials).
- [ ] **Step 2: Run** `cd packages/shared && TZ=America/Los_Angeles bun test src && TZ=Pacific/Auckland bun test src` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command — PASS; `bunx tsc --noEmit` in `packages/shared`, and in `apps/mobile` (palette type change) — only the known `ExternalLink.tsx` error.
- [ ] **Step 5: Commit** `feat(shared): month helpers and flock, summary tokens` with the four files.

### Task 2: Server — `stats.getMonthSummary`

**Files:**
- Create: `apps/web/src/lib/month-summary.ts`, `apps/web/src/lib/month-summary.test.ts`
- Modify: `apps/web/src/lib/date-input.ts`, `apps/web/src/lib/date-input.test.ts`, `apps/web/src/services/stats.service.ts`, `apps/web/src/services/stats.service.test.ts`, `apps/web/src/server/trpc/router/stats.ts`, `docs/superpowers/specs/2026-12-02-homestead-redesign-design.md` (append to the `getMonthSummary` sentence under "Daily aggregation": "Input also takes the client's `today`; months after today's month are rejected; for the current month the average and days logged count the days through today. Output also carries `month`, `days`, `daysInMonth`, `totalSpent`.")

**Interfaces:**
- Consumes: Task 1 helpers; `averagePerDay`, `perDozen`; `logsRepo.getDailyTotals(db, flockId, from, to)`, `logsRepo.getBreedTotals(…)`, `expensesRepo.getCategoryTotals(…)` (step 3); `assertFlockOwner`.
- Produces:
  - `monthSummaryInput = z.object({ flockId: z.string(), month: z.string().refine(isMonthString), today: z.string().refine(isDateOnly) }).refine(v => v.month <= monthOfDateOnly(v.today))` in `date-input.ts`.
  - `type MonthSummary = { month: MonthString; from: DateOnly; to: DateOnly; days: number; daysInMonth: number; totalEggs: number; avgPerDay: number; daysLogged: number; bestDay: { date: DateOnly; total: number } | null; daily: { date: DateOnly; total: number }[]; breedTotals: { breedId: string | null; total: number }[]; expensesByCategory: { category: string; total: number }[]; totalSpent: number; perDozen: number | null }`.
  - `monthRange(month: MonthString): { from: DateOnly; to: DateOnly }` — `[first of month, first of next month)`.
  - `summarizeMonth(month: MonthString, today: DateOnly, reads: { daily: { date: string; total: number }[]; breeds: { breedId: string | null; total: number }[]; categories: { category: string; total: number }[] }): MonthSummary` — `days` = day of month of `today` when `month` is today's month, else `daysInMonthOf(month)`; `daily` ascending by date; `daysLogged` = number of distinct dates in `daily` (a 0-egg log counts as logged); `bestDay` = highest total > 0, ties → latest date, else null; `expensesByCategory` sorted by total desc; `totalSpent` = Σ; `perDozen` from the shared helper.
  - `statsService.getMonthSummary(p: { userId: string; flockId: string; month: MonthString; today: DateOnly }): Promise<MonthSummary>` — `assertFlockOwner` first, then the three repository reads in parallel over `monthRange(month)`, `Number(...)` on totals, then `summarizeMonth`.
  - `stats.getMonthSummary` query, input `monthSummaryInput`, passing `ctx.session.user.id`. `stats.getFlockSummary` unchanged.

- [ ] **Step 1: Write failing tests.** `month-summary.test.ts`: `monthRange("2026-12")` → `{from:"2026-12-01",to:"2027-01-01"}`; November with today `2026-12-03`, daily totals summing 248 over 30 dates incl. a 13 on `2026-11-14` and a 13 on `2026-11-21`, categories feed 58 / bedding-as-`other` 13 → `days` 30, `avgPerDay` ≈ 8.27, `daysLogged` 30, `bestDay` `{date:"2026-11-21",total:13}`, `totalSpent` 71, `perDozen` ≈ 3.435, categories in desc order; December with today `2026-12-03` and 20 eggs → `days` 3, `daysInMonth` 31, `avgPerDay` ≈ 6.67; `2028-02` past → `days` 29; no logs → `totalEggs` 0, `bestDay` null, `avgPerDay` 0, `perDozen` null, `daysLogged` 0; a date with total 0 counts in `daysLogged` but is never `bestDay`. `date-input.test.ts`: `monthSummaryInput` rejects `month:"2026-13"`, rejects `month:"2027-01"` with today `2026-12-03`, accepts `"2026-12"` and `"2025-06"` with that today, rejects `today:"2026-02-30"`. `stats.service.test.ts` (extend its mocks with `getDailyTotals`): owner rejects `NOT_FOUND` → `getMonthSummary` rejects `NOT_FOUND` and none of the three reads ran; on success each read received `("f1", "2026-11-01", "2026-12-01")`; string totals (`"7"`, `"29.5"`) arrive as numbers.
- [ ] **Step 2: Run** `cd apps/web && TZ=Pacific/Auckland bun test src/lib/month-summary.test.ts src/lib/date-input.test.ts src/services/stats.service.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command, again with `TZ=America/Los_Angeles` — PASS; `cd apps/web && bunx tsc --noEmit -p .` — exit 0; `cd apps/mobile && bunx tsc --noEmit` — only the known error.
- [ ] **Step 5: Commit** `feat(api): month summary for the current flock` with the files above.

### Task 3: Server — flocks, breeds and tasks act only on your own rows

**Files:**
- Create: `apps/web/src/services/breeds.service.test.ts`, `apps/web/src/services/tasks.service.test.ts`
- Modify: `apps/web/src/services/flocks.service.ts`, `apps/web/src/services/flocks.service.test.ts`, `apps/web/src/server/trpc/router/flocks.ts`, `apps/web/src/data/breeds.repository.ts`, `apps/web/src/services/breeds.service.ts`, `apps/web/src/server/trpc/router/breeds.ts`, `apps/web/src/data/tasks.repository.ts`, `apps/web/src/services/tasks.service.ts`, `apps/web/src/server/trpc/router/tasks.ts`, `apps/web/src/actions/flocks.actions.ts`, `apps/web/src/actions/tasks.actions.ts`, any other caller `bunx tsc --noEmit -p .` flags, `docs/superpowers/specs/2026-12-02-homestead-redesign-design.md` (add after "Delete ownership (step 3 …)": "- **Ownership checks (step 4, security exception to the write freeze).** `flocks.getFlock`, `flocks.updateFlock`, `breeds.createBreed` / `updateBreed` / `deleteBreed`, `tasks.markComplete` / `updateTask` / `deleteTask`, `auth.setDefaultFlock` and `auth.markNotificationasRead` act only on the server-resolved user's own rows, else `NOT_FOUND`; `updateBreed` cannot move a breed to another flock; `auth.getUser` returns only the caller. Inputs unchanged; the web actions pass the current user.")

**Interfaces:**
- Consumes: `assertFlockOwner(flockId, userId)`; `currentUsr()` from `@lib/auth` in web actions (throw `"Unauthorized"` without one, as `logs.actions.ts` does since step 3).
- Produces:
  - `flocksService.getFlockWithTasks(flockId: string, userId: string)` — asserts first; the router passes `ctx.session.user.id` (its "Flock not found" path becomes the `NOT_FOUND` from the assert).
  - `flocksService.updateFlock(id: string, userId: string, data)` — asserts `id` first; router and `flocks.actions.ts` pass the user.
  - `breedsRepo.getBreedFlockId(dbOrTx, breedId: string): Promise<string | null>`; `breedsService.createBreed(data, userId)` asserts `data.flockId`; `updateBreed(data, userId)` — breed missing → `NOT_FOUND`; asserts the breed's stored flock; `data.flockId !== stored` → `NOT_FOUND`; `deleteBreed(breedId, userId)` — missing → `NOT_FOUND`, asserts the stored flock.
  - `tasksRepo.getTaskFlockId(dbOrTx, taskId: string): Promise<string | null>`; `tasksService.assertTaskOwner(taskId: string, userId: string): Promise<void>` (missing → `NOT_FOUND`, then `assertFlockOwner` on its flock); `markTaskAsComplete(taskId, recurrence, userId)`, `updateTask(data, userId)`, `deleteTask(taskId, userId)` call it first. Routers and `tasks.actions.ts` pass the user. `createTask` unchanged.
  - All `NOT_FOUND`s are `TRPCError`s thrown before any write, outside `withTransaction` retries.

- [ ] **Step 1: Write failing tests** (stubs as in `stats.service.test.ts`). `flocks.service.test.ts`: `getFlockWithTasks("f2","u1")` with the owner check rejecting → `NOT_FOUND`, neither `getFlockById` nor `getFlockTasks` called; `updateFlock` likewise never calls the repository update. `breeds.service.test.ts`: create for another user's flock → `NOT_FOUND`, `createBreed` repo not called; update of a missing breed → `NOT_FOUND`; update of breed `b1` stored in `f1` with input `flockId:"f2"` (both owned) → `NOT_FOUND`, no write; update with matching flock → repo called with the input; delete of a breed in another user's flock → `NOT_FOUND`, no write. `tasks.service.test.ts`: each of `markTaskAsComplete`, `updateTask`, `deleteTask` for a missing task or another user's flock → `NOT_FOUND`, no repository write; own task → the write runs once.
- [ ] **Step 2: Run** `cd apps/web && bun test src/services/flocks.service.test.ts src/services/breeds.service.test.ts src/services/tasks.service.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command — PASS; `bunx tsc --noEmit -p .` in `apps/web` — exit 0; `bunx tsc --noEmit` in `apps/mobile` — only the known error.
- [ ] **Step 5: Commit** `fix(api): flock, breed and task procedures check ownership` with the files above.

### Task 4: Server — default flock, notification read and user lookup check ownership

**Files:**
- Create: `apps/web/src/services/notifications.service.test.ts`, `apps/web/src/services/users.service.test.ts`
- Modify: `apps/web/src/data/notifications.repository.ts`, `apps/web/src/services/notifications.service.ts`, `apps/web/src/services/users.service.ts`, `apps/web/src/server/trpc/router/auth.ts`, `apps/web/src/actions/notifications.actions.ts`

**Interfaces:**
- Produces:
  - `notificationsRepo.markNotificationAsRead(dbOrTx, notificationId: string, userId: string)` — `update … set read = true where id = ? and userId = ?` returning; `notificationsService.markNotificationAsRead(id: string, userId: string)` throws `NOT_FOUND` when nothing was updated (no retry of a `TRPCError`). The router passes `ctx.session.user.id`; the web action resolves the user with `currentUsr()`.
  - `usersService.setDefaultFlock(userId, flockId)` calls `assertFlockOwner(flockId, userId)` first.
  - `usersService.sessionUserFor(clerkId: string, sessionUser: { clerkId: string | null; secondaryClerkId: string | null }): typeof sessionUser` — returns `sessionUser` when `clerkId` is `""` or equals either of its ids, else throws `NOT_FOUND`; `auth.getUser` returns `sessionUserFor(input.clerkId, ctx.session.user)` (no lookup of other users).

- [ ] **Step 1: Write failing tests.** `notifications.service.test.ts`: repo returns `[]` → `NOT_FOUND`, called once; returns a row → it is returned; the repo receives `("n1", "u1")`; repository-level `.toSQL()` of the built update references `userId`. `users.service.test.ts`: `setDefaultFlock` with the owner check rejecting → `NOT_FOUND`, repository not called; `sessionUserFor("", u)` and `sessionUserFor(u.clerkId, u)` and `sessionUserFor(u.secondaryClerkId, u)` → `u`; `sessionUserFor("user_other", u)` → `NOT_FOUND`.
- [ ] **Step 2: Run** `cd apps/web && bun test src/services/notifications.service.test.ts src/services/users.service.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command — PASS; `bunx tsc --noEmit -p .` in `apps/web` — exit 0; mobile tsc — only the known error.
- [ ] **Step 5: Commit** `fix(api): default flock, notification read and user lookup check ownership`.

### Task 5: Mobile pure logic — Flock screen and Monthly summary

**Files:**
- Create: `apps/mobile/lib/flock.ts`, `apps/mobile/lib/flock.test.ts`, `apps/mobile/lib/summary.ts`, `apps/mobile/lib/summary.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers; `formatMoney`, `formatPerDozen`, `formatPerDay`, `formatTarget`, `categoryLabel` (`lib/money.ts`); `breedRateRows`, `BreedInfo`, `BreedRateRow` (`lib/trends.ts`); `recurrenceOptions`, `dailyTarget`, `flockBirds`, `percentOfTarget`.
- Produces (`lib/flock.ts`):
  - `displayableImage(url: string | null | undefined): string | null` — the URL when it starts with `http://` or `https://`, else null.
  - `breedInitials(label: string): string` — first letters of the first and last words, upper-case ("Rhode Island Red" → "RR", "Barred Rock" → "BR"); one word → its first two letters ("Silkie" → "SI"); blank → "?".
  - `type FlockBreed = { id: string; name: string | null; breed: string; count: number; averageProduction: number; imageUrl: string | null; deleted: boolean }` (a `getFlock` breed).
  - `type FlockBreedRow = { id: string; label: string; initials: string; imageUrl: string | null; tone: "warm" | "primary" | "action"; meta: string; accessibilityLabel: string; breed: FlockBreed }`; `flockBreedRows(breeds: FlockBreed[], rates: { breedId: string | null; total: number }[] | null, days: number): FlockBreedRow[]` — non-deleted only, server order; label `name` if non-empty else `breed`; tones cycle warm → primary → action; meta `` `${count} ${count === 1 ? "hen" : "hens"}` `` plus `` ` · ${formatPerDay(total / days)} eggs a day` `` when `rates` is non-null (0 when the breed has none); label `` `${label}, ${meta}. Edit breed` ``.
  - `flockStripItems(breeds: FlockBreed[]): { label: string; value: string; tone?: "action" }[]` — non-deleted only: Birds `flockBirds`, Breeds count, Daily target `formatTarget(dailyTarget)` (tone action), "–" when there are no breeds.
  - `type RecurringChore = { id: string; title: string; recurrenceLabel: string }`; `recurringChores(tasks: { id: string; title: string; recurrence: string | null; completed: boolean; dueDate: string | null }[]): RecurringChore[]` — `recurrence` not `""`, `"never"` or null, not completed; due date ascending (null last), then title; label from `recurrenceOptions`, else the raw value capitalised.
  - `summaryLinkView(month: MonthString, totals: { totalEggs: number; totalSpent: number } | null): { title: string; meta: string | null; accessibilityLabel: string }` — title `` `${MMMM} summary` ``; meta `` `${n} ${n === 1 ? "egg" : "eggs"} · ${formatMoney(spent, { whole: true })} spent` `` or null while loading.
- Produces (`lib/summary.ts`):
  - `type MonthSummary` — the server's shape (Task 2), redeclared here (the mobile tsconfig can't resolve web types).
  - `summaryMonthParam(param: string | string[] | undefined, today: DateOnly): MonthString` — a valid month ≤ today's month, else today's month.
  - `monthTitle(m: MonthString): string` ("November 2026"); `monthStepper(m: MonthString, today: DateOnly): { prev: { month: MonthString; label: string; accessibilityLabel: string }; next: { … } | null }` — labels `MMM` ("Oct"), accessibility "Previous month, October 2026" / "Next month, December 2026"; `next` null when `m` is today's month.
  - `summaryHeadline(s: MonthSummary, flockName: string, target: number): { caption: string; total: string; line: string; accessibilityLabel: string }` — caption `` `${flockName} laid` ``; line `` `${formatPerDay(avg)} a day` `` plus `` `, ${pct}% of the breed target of ${formatTarget(target)}` `` when `target > 0`; label `` `${flockName} laid ${total} eggs in ${monthTitle}, ${line}` ``.
  - `summaryStripItems(s: MonthSummary): { label: string; value: string; tone?: "action" }[]` — Best day (`String(bestDay.total)` or "–"), Days logged `` `${daysLogged} of ${days}` ``, Per dozen `formatPerDozen` (tone action).
  - `type SpendingRow = { key: string; label: string; value: string; ratio: number; tone: "warm" | "warmSoft"; accessibilityLabel: string }`; `spendingRows(s: MonthSummary): SpendingRow[]` — category order from the server, `categoryLabel`, `formatMoney(total, { whole: true })`, `ratio = total / totalSpent` (0 when 0), tones alternate; `spendingTotal(s): string` — `` `${formatMoney(totalSpent, { whole: true })} total` ``.
  - `summaryBreedRows(s: MonthSummary, breeds: BreedInfo[]): BreedRateRow[]` — `breedRateRows(s.breedTotals, breeds, s.days)`.
  - `summaryShareText(s: MonthSummary, flockName: string, target: number): string` — exact copy: with eggs `` `${flockName}, ${monthTitle}: ${total} eggs, ${perDay} a day` `` + `` ` (${pct}% of the breed target of ${t})` `` when `target > 0` + `` `. Best day: ${n} eggs on ${MMM d}. ${daysLogged} of ${days} days logged.` ``; without eggs `` `${flockName}, ${monthTitle}: no eggs logged.` ``; then, when `totalSpent > 0`, `` ` Spent ${formatMoney(spent, { whole: true })}` `` + `` `, ${formatPerDozen(perDozen)} per dozen` `` when `perDozen` is non-null + `"."`.

- [ ] **Step 1: Write failing tests.** `flock.test.ts`: `displayableImage("https://x/y.jpg")` → same; `"file:///var/a.jpg"`, `""`, `null` → null. `breedInitials` cases above. `flockBreedRows` with RIR 6 (rates 102), Barred Rock 5 (84), Easter Egger 5 (63), a deleted breed, days 30 → three rows, metas `"6 hens · 3.4 eggs a day"`, `"5 hens · 2.8 eggs a day"`, `"5 hens · 2.1 eggs a day"`, tones warm/primary/action, the deleted breed absent; `rates` null → `"6 hens"`; a breed with count 1 → `"1 hen"`; `imageUrl` `"file://…"` → null. `flockStripItems` → `["16", "3", "12"]` values for 6×0.75 + 5×0.9 + 5×0.6 (= 12), `"–"` target with no breeds. `recurringChores`: drops `""`, `"never"`, null and completed; `"daily"` → "Daily", `"fortnightly"` → "Fortnightly"; ordered by due date. `summaryLinkView("2026-11", {totalEggs:248,totalSpent:71})` → `"November summary"`, `"248 eggs · $71 spent"`; null totals → meta null. `summary.test.ts`: `summaryMonthParam` with `"2026-11"`, `["2026-11"]`, `"2027-01"` (future), `"2026-13"`, `undefined` and today `2026-12-03` → `"2026-11"`, `"2026-11"`, `"2026-12"`, `"2026-12"`, `"2026-12"`; `monthStepper("2026-12","2026-12-03").next` null and `prev.label` `"Nov"`; `monthStepper("2026-01", …).prev.month` `"2025-12"`. With the November fixture (248 eggs, 30 days, best 13, spent 71, per dozen 3.435, target 12): headline line `"8.3 a day, 69% of the breed target of 12"`; target 0 → `"8.3 a day"`; strip `["13", "30 of 30", "$3.43"]`; spending feed 58 / other 13 → ratios ≈ 0.817 / 0.183, labels "Feed"/"Other", values "$58"/"$13", total `"$71 total"`; share text `"Main Coop, November 2026: 248 eggs, 8.3 a day (69% of the breed target of 12). Best day: 13 eggs on Nov 21. 30 of 30 days logged. Spent $71, $3.43 per dozen."`; no eggs and no spend → `"Main Coop, November 2026: no eggs logged."`; no eggs with $12.50 spent → ends `" Spent $13."`.
- [ ] **Step 2: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib/flock.test.ts lib/summary.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib` — PASS.
- [ ] **Step 5: Commit** `feat(mobile): flock rows, recurring chores and monthly summary views`.

### Task 6: Mobile pure logic — notifications, settings and the pinned current flock

**Files:**
- Create: `apps/mobile/lib/notifications.ts`, `apps/mobile/lib/notifications.test.ts`, `apps/mobile/lib/settings.ts`, `apps/mobile/lib/settings.test.ts`
- Modify: `apps/mobile/lib/currentFlock.ts`, `apps/mobile/lib/currentFlock.test.ts`, `apps/mobile/providers/CurrentFlockProvider.tsx`

**Interfaces:**
- Consumes: `utcTimestampToDate`, `toDateOnly`, `isMonthString`; `Appearance` (`lib/appearance.ts`).
- Produces (`lib/notifications.ts`):
  - `type NotificationItem = { id: string; title: string; message: string; date: string; read: boolean; link: string; action: string }`.
  - `type NotificationTarget = { pathname: "/(app)/flocks/[flockId]/summary"; params: { flockId: string; month?: string } } | { pathname: "/(app)/flocks/[flockId]"; params: { flockId: string } } | { pathname: "/(app)/(tabs)" | "/(app)/(tabs)/trends" | "/(app)/(tabs)/history" | "/(app)/settings" }`.
  - `notificationTarget(link: string): NotificationTarget | null` — strips an `http(s)://host` prefix only for `flocknerd.com` hosts (any other host → null); `/app/flocks/{id}/summary?month=MM&year=YYYY` → summary with `month: "YYYY-MM"` when both form a valid month, else without `month`; `/app/flocks/{id}` (optionally with a trailing slash) → flock; `/app` → Today; `/app/trends` → Trends; `/app/history`, `/app/logs`, `/app/expenses` → History; `/app/settings` → Settings; anything else → null.
  - `type NotificationRowView = { id: string; title: string; meta: string; unread: boolean; actionLabel: string; target: NotificationTarget | null; accessibilityLabel: string }`; `type NotificationGroup = { key: "today" | "earlier"; title: "Today" | "Earlier"; unreadLabel: string | null; rows: NotificationRowView[] }`; `groupNotifications(items: NotificationItem[], today: DateOnly): NotificationGroup[]` — local calendar day of the UTC timestamp (an unparseable or future date counts as Today); server order kept; empty groups omitted; meta per "Claude's calls"; `unreadLabel` `` `${n} unread` `` when n > 0; `actionLabel` = `action` or "View"; label `` `${unread ? "Unread. " : ""}${title}. ${message}. ${when}` ``.
- Produces (`lib/settings.ts`):
  - `PRIVACY_POLICY_URL: string | null = null`.
  - `signInMethodLabel(providers: string[], email: string | null): string` — a provider containing `apple` → "Signed in with Apple"; containing `google` → "Signed in with Google"; else the email; else "Signed in".
  - `profileName(u: { fullName: string | null; firstName: string | null; email: string | null }): string` (full name → first name → email → "Your account"); `profileInitial(name: string): string` (first letter, upper-case, "?" when blank).
  - `APPEARANCE_OPTIONS: { value: Appearance; label: string }[]` = System, Light, Dark; `appearanceLabel(a: Appearance): string`.
  - `defaultFlockLabel(flocks: { id: string; name: string }[], defaultId: string | null | undefined): string` — that flock's name, else "Not set".
  - `appVersion(config: { version?: string } | null | undefined): string` — the version, else "–".
- Produces (`lib/currentFlock.ts`): `pinSelection(selectedId: string | null, resolvedId: string | null): string | null` — `selectedId ?? resolvedId`. `CurrentFlockProvider` sets `selectedId` to `pinSelection(selectedId, state.flockId)` in an effect once the state resolves, so later default changes don't move the current flock; `resolveCurrentFlockId` still falls back when the pinned flock disappears.

- [ ] **Step 1: Write failing tests.** `notifications.test.ts`: `notificationTarget("/app/flocks/f1/summary?month=11&year=2026")` → summary `{flockId:"f1", month:"2026-11"}`; `month=1&year=2027` → `"2027-01"`; `month=13&year=2026` and missing year → summary without `month`; `"https://flocknerd.com/app/flocks/f1"` → flock; `"https://evil.example/app/flocks/f1"`, `""`, `"/blog/x"`, `"/app/flocks/"` → null; `"/app/logs"` → History. `groupNotifications` with today `2026-12-03` under both `TZ`s: a timestamp at local noon today → Today group, meta starts with the local `h:mm a`; yesterday → Earlier, meta `"Wed, Dec 2 · …"`; 2025 → `", 2025"`; two unread today → `unreadLabel` `"2 unread"`; all read → null; no Earlier items → one group; a row whose link maps nowhere has `target` null; label of an unread row starts `"Unread. "`. `settings.test.ts`: `signInMethodLabel(["oauth_apple"], "a@b.c")` → "Signed in with Apple"; `["google"]` → "Signed in with Google"; `[]` with an email → the email; `[]` without → "Signed in"; `profileName`, `profileInitial("")` → "?"; `defaultFlockLabel` with a missing id → "Not set"; `appearanceLabel("dark")` → "Dark"; `appVersion(null)` → "–". `currentFlock.test.ts`: `pinSelection(null, "f1")` → "f1"; `pinSelection("f2", "f1")` → "f2"; then `currentFlockState` with `selectedId: "f1"` and a new `defaultFlockId: "f2"` still resolves "f1".
- [ ] **Step 2: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib/notifications.test.ts lib/settings.test.ts lib/currentFlock.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** (and the provider effect).
- [ ] **Step 4: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib` — PASS; `bunx tsc --noEmit` — only the known error.
- [ ] **Step 5: Commit** `feat(mobile): notification groups and links, settings labels, pinned current flock`.

### Task 7: Refresh helpers for the step-4 mutations

**Files:**
- Modify: `apps/mobile/lib/refresh.ts`, `apps/mobile/lib/refresh.test.ts`

**Interfaces:**
- Consumes: `refreshQueries`, `refreshTargets`, `fetchAfterSave` (step 3).
- Produces:
  - `LOG_CHANGE_QUERIES` and `EXPENSE_CHANGE_QUERIES` each gain `"stats.getMonthSummary"` (the Flock summary link and the Summary screen show both eggs and spend).
  - `RefreshUtils` gains `stats.getMonthSummary: Proc<{ flockId: string }>`, `flocks.getFlocks: Proc<undefined>`, `auth: { getUser: Proc<{ clerkId: string }> & { fetch(input: { clerkId: string }, opts?: { staleTime?: number }): Promise<unknown> }; getUserNotifications: Proc<undefined>; getUserUnreadNotifications: Proc<undefined> }`.
  - `refreshAfterFlockChange(utils: RefreshUtils, flockId: string): Promise<void>` — cancels then invalidates `flocks.getFlocks` (whole procedure, both steps) and `flocks.getFlock({ flockId })` (that input, both steps). Never rejects.
  - `refreshAfterDefaultFlock(utils: RefreshUtils): Promise<boolean>` — `fetchAfterSave` of `auth.getUser({ clerkId: "" })` with `staleTime: 0`; true when the re-read succeeded; never rejects.
  - `refreshAfterNotificationRead(utils: RefreshUtils): Promise<void>` — cancels then invalidates `auth.getUserNotifications` and `auth.getUserUnreadNotifications` (whole procedures). Never rejects.

- [ ] **Step 1: Write failing tests** in `refresh.test.ts`. Recording fake utils: both change lists contain `stats.getMonthSummary`; `refreshAfterFlockChange(utils,"f1")` records `getFlocks.cancel()`, `getFlock.cancel({flockId:"f1"})` before `getFlocks.invalidate()`, `getFlock.invalidate({flockId:"f1"})` and nothing else; `refreshAfterNotificationRead` records exactly the two notification procedures, cancels first; `refreshAfterDefaultFlock` cancels then fetches `getUser({clerkId:""})`, resolves `false` (not reject) when the fetch rejects. Real utils (`createTRPCQueryUtils` with the existing `testLink` table): an in-flight `stats.getMonthSummary` read under an observer is cancelled and refetched with post-save data after `refreshAfterExpense(utils)`, never left idle pending; with `flocks.getFlock({flockId:"f2"})`'s first read in flight under an observer, `refreshAfterFlockChange(utils,"f1")` leaves it to finish with data.
- [ ] **Step 2: Run** `cd apps/mobile && bun test lib/refresh.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify** in `apps/mobile`: both-`TZ` `bun test lib` (PASS), `bunx tsc --noEmit` (only the known error), the hex check (Tasks 1–8 list), the iOS export (succeeds).
- [ ] **Step 5: Commit** `feat(mobile): refresh after flock, default-flock and notification changes; month summary on every save`.

### Task 8: Kit additions

**Files:**
- Create: `apps/mobile/components/ui/PushedHeader.tsx`, `apps/mobile/components/ui/PillButton.tsx`, `apps/mobile/components/ui/SectionHeader.tsx`, `apps/mobile/components/ui/BarRow.tsx`, `apps/mobile/components/ui/ChoiceList.tsx`
- Modify: `apps/mobile/components/ui/StatStrip.tsx`, `apps/mobile/components/ui/Icon.tsx`, `apps/mobile/components/ui/index.ts`, `apps/mobile/app/dev/ui.tsx`

**Interfaces:**
- Produces:
  - `Icon` adds `back` (Lucide `ChevronLeft`) and `share` (Lucide `Share`).
  - `PushedHeader` — `{ title: string; onBack?: () => void; right?: ReactNode }`: row, gap 12, centred; back `IconButton` 44 (`back`, label "Back"); title `type.pushedTitle` `colors.primary`, flex 1, `numberOfLines={2}`, `maxFontSizeMultiplier={1.3}`, role header; `right` after it. Default `onBack`: `router.canGoBack() ? router.back() : router.replace("/(app)/(tabs)")`.
  - `PillButton` — `{ label: string; onPress: () => void; accessibilityLabel?: string; tone?: "surface" | "muted"; size?: "md" | "sm"; disabled?: boolean }`: `md` 44 high, padding 0 16, 14/600 `primary` on surface + 1 px border ("Edit"); `sm` 36 high, padding 0 14, 13/600 `primary` on `surfaceMuted`, `hitSlop` 4 ("View"); radius half the height; role button.
  - `SectionHeader` — `{ title: string; note?: string | null; action?: { label: string; onPress: () => void; accessibilityLabel?: string } }`: padding 0 4, space-between, baseline; title `type.section` `primary`, role header; right either the note (13 `textAccent`) or the action as a 13/600 `primary` underlined text button with `hitSlop` to 44 pt.
  - `StatStrip` gains `variant: "card"`: `hero.bg` fill, radius 20, `paddingVertical` 12, dividers `hero.divider`, labels 12 `hero.muted`, values `type.stat` `hero.text` (`tone: "action"` → `colors.action`). Hero and surface variants unchanged.
  - `BarRow` — `{ label: string; value: string; ratio: number; color: string; divider: boolean; accessibilityLabel: string }`: padding 10 0, gap 6; line 15 (label 600 `text`, value Bricolage 800 tabular); 8 pt `track` bar radius 4, fill width `clamp(ratio, 0, 1)`; one accessibility element; 1 px `divider` unless last.
  - `ChoiceList` — `{ options: { value: string; label: string; meta?: string }[]; selected: string | null; busyValue?: string | null; disabled?: boolean; onSelect(value: string): void }`: `Row`s with a `check` icon (`colors.success`) on the selected one, `selected` accessibility state, the busy row shows a small `ActivityIndicator` and meta "Saving…", every row disabled while busy. Plain props only, so it renders inside a `Sheet` portal.
  - Gallery: `PushedHeader` with a long title and an Edit pill at 320 pt, both pills, `SectionHeader` with note and with action, the card strip, two `BarRow`s, a `ChoiceList` in a `Sheet` with a busy row.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** as Task 7 Step 4; in the gallery check both pills and the section action report ≥ 44 pt in the Accessibility Inspector.
- [ ] **Step 3: Commit** `feat(mobile): pushed header, pills, section header, bar row, choice list, card strip`.

### Task 9: Flock screen

**Files:**
- Create: `apps/mobile/components/flock/FlockPhoto.tsx`, `apps/mobile/components/flock/BreedList.tsx`, `apps/mobile/components/flock/ChoreList.tsx`, `apps/mobile/components/flock/SummaryLink.tsx`
- Modify (rewrite): `apps/mobile/app/(app)/flocks/[flockId]/index.tsx`; Modify: `apps/mobile/app/(app)/_layout.tsx` (flock index `headerShown: false`)

**Interfaces:**
- Consumes: Task 5 `lib/flock.ts`; Task 8 kit, `Card`, `StateCard`, `ScreenColumn`; `trendsWindow`; `useTodayOnFocus`; `useChoreCompletions`, `taskRowView`; `BreedFormModal` (props unchanged until Task 10: `{ visible, onClose, flockId, breed }`), `EditTaskModal`; `trpc.flocks.getFlock({ flockId })`, `trpc.stats.getBreedRates(trendsWindow("30d", today) + flockId)`, `trpc.stats.getMonthSummary({ flockId, month: monthOfDateOnly(today), today })`.
- Produces:
  - `FlockPhoto` — `{ uri: string | null; name: string }`: renders nothing when `uri` is null or the image fails (`onError` → hidden); else `expo-image` 112 pt high, radius 20, `contentFit="cover"`, `accessibilityLabel` `` `Photo of ${name}` ``.
  - `BreedList` — `{ rows: FlockBreedRow[]; onPress(row: FlockBreedRow): void }`: card padding 0 14; rows min 56, gap 12; 36 pt round avatar (photo via `FlockPhoto`-style fallback to initials 13/700 on the tone's muted fill: warm `warmMuted`/`warmText`, primary `surfaceMuted`/`primary`, action `actionMuted`/`onActionMuted`); title 15/600, meta 12 `textMuted`; `chevronRight` 16 `sage`; divider unless last. Empty: "No breeds yet" (muted) inside the card.
  - `ChoreList` — `{ chores: RecurringChore[]; onPress(id: string): void; isEditable(id: string): boolean }`: rows min 48, title 15/600, right label 13 `textAccent`; a pending chore's row is disabled. Empty: "No recurring chores".
  - `SummaryLink` — `{ view: ReturnType<typeof summaryLinkView>; onPress(): void }`: card with one 56 pt row, chevron.
- Screen: `PushedHeader` title = flock name, right = `PillButton` "Edit" (label `` `Edit ${name}` ``) → `/(app)/flocks/${flockId}/edit`. Then `FlockPhoto` (`displayableImage(flock.imageUrl)`), `StatStrip variant="card"` with `flockStripItems`, description (15 `textMuted`) when non-empty, `SectionHeader` "Breeds" with action "Add breed" + `BreedList`, `SectionHeader` "Recurring chores" + `ChoreList`, `SummaryLink` → `/(app)/flocks/${flockId}/summary`. Breed tap → `BreedFormModal` with that row's `breed`; "Add breed" → `BreedFormModal` with `breed={null}`. Chore tap → `EditTaskModal` only when `taskRowView(task, chores.state(id)).editable`. Not-found / error / loading via `StateCard` per Global Constraints. Pull to refresh: the three queries. After this task no file imports `LogEggsModal`, `LogExpenseModal`, `ProductionChart` or `ExpenseChart`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** as Task 7 Step 4 with the hex list after Task 9; `grep -rn "LogEggsModal\|LogExpenseModal\|ProductionChart\|ExpenseChart" apps/mobile/app apps/mobile/components apps/mobile/providers apps/mobile/hooks` → only the four files themselves. Compare against `Flock.html` and `dark/Flock.html` (gallery or simulator).
- [ ] **Step 3: Commit** `feat(mobile): Flock screen`.

### Task 10: Breed form and Edit flock, restyled, photo pickers hidden

**Files:**
- Modify: `apps/mobile/components/BreedFormModal.tsx`, `apps/mobile/app/(app)/flocks/[flockId]/edit.tsx`, `apps/mobile/app/(app)/_layout.tsx` (edit `headerShown: false`), `apps/mobile/lib/flock.ts`, `apps/mobile/lib/flock.test.ts`

**Interfaces:**
- Consumes: `refreshAfterBreedChange`, `refreshAfterFlockChange` (Task 7); `useCurrentFlock().beginSave`; kit (`PushedHeader`, `PrimaryButton`, `Chip`, `Card`); `displayableImage`.
- Produces:
  - In `lib/flock.ts`: `breedSavePayload(draft: { name: string; breed: string; description: string; count: number; averageProduction: number }, existing: { id: string; imageUrl: string | null } | null, flockId: string)` → the `createBreed` input (no `imageUrl`) when `existing` is null, else the `updateBreed` input with `id` and `imageUrl: existing.imageUrl ?? ""`; `flockSavePayload(draft: { name: string; description: string; type: string }, flock: { id: string; imageUrl: string | null })` → `updateFlock` input with `imageUrl: flock.imageUrl` unchanged (both trim text).
  - `BreedFormModal` (same props): theme colours and kit only; fields and validation as today; the photo picker and its button removed, an existing displayable photo shown read-only (36 pt round, as in `BreedList`); one yellow Save (`PrimaryButton`, "Add breed" / "Save breed"); "Delete breed" as a `warmText` text button with the alert "Delete Breed" / `` `Delete ${label}? Past egg logs keep its name.` `` (Cancel / Delete destructive). Saves and delete follow the Global Constraints save discipline: target `flockId` and breed id captured at tap, in-flight ref, `beginSave()` released once in `finally`, the modal stays open until the server confirms, then closes with a success haptic while `refreshAfterBreedChange(utils, flockId)` finishes under the lock; errors toast and keep the form.
  - `edit.tsx`: `PushedHeader` "Edit flock"; name, description, type `Chip`s (Chickens / Ducks / Quail / Other, as today), the existing photo read-only when displayable; the image picker removed; one yellow "Save" disabled until the name is non-empty; save via `flockSavePayload`, in-flight ref, `beginSave()`, `router.back()` only after the server confirms and `refreshAfterFlockChange(utils, flockId)` has run (lock released in `finally`). Loading / not-found / error via `StateCard`.

- [ ] **Step 1: Write failing tests** in `flock.test.ts`: `breedSavePayload` for a new breed has no `imageUrl` key and carries `flockId`; for an existing breed with `imageUrl: "https://x/b.jpg"` it sends that URL unchanged; with `imageUrl: null` it sends `""`; names are trimmed. `flockSavePayload` with `imageUrl: "file:///local.jpg"` sends that value unchanged (never `null` or `""` over the stored value).
- [ ] **Step 2: Run** `cd apps/mobile && bun test lib/flock.test.ts` — FAIL; implement the two functions; run — PASS.
- [ ] **Step 3: Implement** the two screens.
- [ ] **Step 4: Verify** as Task 7 Step 4 with the hex list after Task 10; `grep -rn "ImagePicker" apps/mobile/components apps/mobile/app` → nothing.
- [ ] **Step 5: Commit** `feat(mobile): restyled breed form and Edit flock; photo pickers wait for uploads`.

### Task 11: Monthly summary screen

**Files:**
- Create: `apps/mobile/app/(app)/flocks/[flockId]/summary.tsx`, `apps/mobile/components/summary/SummaryHero.tsx`, `apps/mobile/components/summary/MonthStepper.tsx`
- Modify: `apps/mobile/app/(app)/_layout.tsx` (`flocks/[flockId]/summary`, `headerShown: false`)

**Interfaces:**
- Consumes: Task 5 `lib/summary.ts`; Task 8 kit; `useCurrentFlock().flocks` (flock name; "Your flock" when absent); `trpc.stats.getMonthSummary({ flockId, month, today })`, `trpc.flocks.getFlockBreeds({ flockId, includeDeleted: true })` (labels; target from the non-deleted rows); RN `Share`.
- Produces:
  - `SummaryHero` — `{ headline: ReturnType<typeof summaryHeadline> }`: card radius 24, padding 18, gap 6; caption 13/600 `textAccent`; total Bricolage 64/64 800 `primary` + "eggs" 16 `textAccent` on one baseline; line 14 `text`; one accessibility element.
  - `MonthStepper` — `{ stepper: ReturnType<typeof monthStepper>; onChange(month: MonthString): void }`: a row, previous left (`` `‹ ${label}` ``), next right when non-null, each a 44 pt text button 14/600 `textAccent`.
- Screen: month from `summaryMonthParam(useLocalSearchParams().month, today)`, held in state, changed by the stepper (`router.setParams({ month })`). `PushedHeader` title `monthTitle(month)`, right = `IconButton` `share` (label "Share summary", disabled until loaded). Then `MonthStepper`, `SummaryHero`, `StatStrip variant="card"` with `summaryStripItems`, `SectionHeader` "Spending" with note `spendingTotal` + a card of `BarRow`s (`hero.warm` / `colors.warmSoft`; "No expenses this month" when empty), `SectionHeader` "By breed" with note "eggs a day" + a card of `BarRow`s from `summaryBreedRows` (value `formatPerDay(perDay)`, colours by position `primary`, `chartMid`, `chartSoft`, Unattributed `sage`; "Add breeds to see eggs by breed" when empty), then the yellow `PrimaryButton` "Share summary". Both share controls call `Share.share({ message: summaryShareText(...) })` (errors toast "Couldn't share."). Hero, strip and breed card wait for summary + breeds; spending waits for the summary only. No `keepPreviousData`: a month change shows loading, never the old month's numbers. Not-found / error / loading via `StateCard`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** as Task 7 Step 4 with the hex list after Task 11; compare against `Summary.html` and `dark/Summary.html`.
- [ ] **Step 3: Commit** `feat(mobile): Monthly summary with share`.

### Task 12: Notifications screen

**Files:**
- Create: `apps/mobile/components/notifications/NotificationRow.tsx`
- Modify (rewrite): `apps/mobile/app/(app)/notifications.tsx`; Modify: `apps/mobile/app/(app)/_layout.tsx` (notifications `headerShown: false`)

**Interfaces:**
- Consumes: Task 6 `groupNotifications`; Task 7 `refreshAfterNotificationRead`; `createDeleteRunner` (`lib/historyFeed.ts`; generic over `{ key }`, used here as the per-id mark-read runner with a no-op `beginSave`); Task 8 kit; `trpc.auth.getUserNotifications`, `trpc.auth.markNotificationasRead`.
- Produces:
  - `NotificationRow` — `{ view: NotificationRowView; divider: boolean; marking: boolean; onView(): void; onMarkRead(): void }`: min 64, gap 12; 10 pt dot (`hero.warm` when unread, transparent otherwise); title 15/600, meta 12 `textMuted` (2 lines max); right `PillButton size="sm" tone="muted"` with `actionLabel` when `target` is non-null. An unread row without a target is itself a button ("Mark as read" hint) calling `onMarkRead`; the row's label is `view.accessibilityLabel`.
- Screen: `PushedHeader` "Notifications" (no right control until step 5). For each group: `SectionHeader` title + note `unreadLabel`, card padding 0 14 with `NotificationRow`s. View: navigate with `router.push(target)` at once, and when unread `runner.run({ key: id })` where `send` = `markNotificationasRead.mutateAsync({ id })`, `refresh` = `refreshAfterNotificationRead(utils)`, `onError` = `showErrorToast("Couldn't mark as read.")`; `marking` while `inFlight(id)`. The dot clears only from the re-read list. Empty: a card "No notifications yet". Loading / error via `StateCard`; pull to refresh.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** as Task 7 Step 4 with the hex list after Task 12; compare against `Notifications.html` and `dark/Notifications.html`.
- [ ] **Step 3: Commit** `feat(mobile): Notifications grouped by day with View links`.

### Task 13: Settings screen, out of the tabs

**Files:**
- Create: `apps/mobile/app/(app)/settings.tsx`, `apps/mobile/components/settings/DefaultFlockSheet.tsx`, `apps/mobile/components/settings/AppearanceSheet.tsx`, `apps/mobile/components/settings/ProfileCard.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/settings.tsx` (becomes `export default function SettingsTab() { return <Redirect href="/(app)/settings" />; }`), `apps/mobile/app/(app)/(tabs)/_layout.tsx` (`settings` declared `options={{ href: null }}` with the other hidden routes; the unread query used only for its badge removed; if step 3's `logs`/`expenses` entries are already gone after a rebase, don't re-add them), `apps/mobile/components/ui/FloatingTabBar.tsx` (drop the `settings` icon entry), `apps/mobile/app/(app)/(tabs)/index.tsx` (avatar → `router.push("/(app)/settings")`), `apps/mobile/app/(app)/_layout.tsx` (`settings`, `headerShown: false`), `apps/mobile/lib/tabLayout.test.ts`

**Interfaces:**
- Consumes: Task 6 `lib/settings.ts`; Task 7 `refreshAfterDefaultFlock`; Task 8 `ChoiceList`, `SectionHeader`, `PushedHeader`; `Sheet`; `useCurrentFlock` (`flocks`, `selectFlock`), `useAppearance`, `useUser`/`useAuth` (Clerk), `useQueryClient`, `expo-constants`, `expo-web-browser`; `trpc.auth.getUser({ clerkId: "" })`, `trpc.auth.setDefaultFlock`.
- Produces:
  - `ProfileCard` — `{ name: string; initial: string; method: string }`: card padding 14, gap 12; 48 pt `primary` circle with the initial (Bricolage 20/800 `onPrimary`); name 16/600, method 13 `textMuted`; one accessibility element.
  - `DefaultFlockSheet` — forwardRef `SheetHandle`, no props: reads `useCurrentFlock`, `getUser` and the mutation in its own body; title "Default flock"; `ChoiceList` of flocks, selected = the user's default. Choosing captures the id; in-flight ref; `busyValue` = that id; `setDefaultFlock.mutateAsync({ flockId })` → `await refreshAfterDefaultFlock(utils)` → `selectFlock(id)` (ignored if it returns false) → success haptic → dismiss. On error toast "Couldn't save. Try again." and the sheet stays with the old selection.
  - `AppearanceSheet` — forwardRef, no props: reads `useAppearance` in its body; `ChoiceList` of `APPEARANCE_OPTIONS`; choosing calls `setAppearance` and dismisses.
- Screen: `PushedHeader` "Settings". `ProfileCard` (`profileName`, `profileInitial`, `signInMethodLabel(user.externalAccounts.map(a => a.provider), primary email)`). With ≥ 1 flock: `SectionHeader` "Flock" + card with a `Row` "Default flock", meta "Opens on the Today screen", trailing `defaultFlockLabel` (a small `ActivityIndicator` while `getUser` loads) + chevron → `DefaultFlockSheet`. `SectionHeader` "App" + card: "Appearance" (trailing `appearanceLabel`) → `AppearanceSheet`; "Privacy policy" only when `PRIVACY_POLICY_URL` (opens with `WebBrowser.openBrowserAsync`); "Version" with `appVersion(Constants.expoConfig)`. Then a white 52 pt "Sign out" button (surface, 1 px border, `primary` 16/600): alert "Sign out" / "Are you sure you want to sign out?" (Cancel / Sign out destructive) → in-flight guard → `await signOut()` → `queryClient.clear()` → `router.replace("/(auth)/sign-in")`; error toast "Couldn't sign out. Try again.". No Reminders section and no Delete account (Claude's calls).

- [ ] **Step 1: Write the failing test** in `tabLayout.test.ts`: routes `index, trends, history, settings, logs, expenses` with the last three hidden → `visibleTabRoutes` returns three, and `tabLayoutFor(390, 3).showInactiveLabels` is `true`.
- [ ] **Step 2: Run** `cd apps/mobile && bun test lib/tabLayout.test.ts` — expect PASS if `visibleTabRoutes` already handles it (step 3), else fix; then implement the rest.
- [ ] **Step 3: Verify** as Task 7 Step 4 with the full hex list; `grep -rn "(tabs)/settings" apps/mobile/app apps/mobile/components` → only the tabs layout entry; `grep -rn "constants/Colors" apps/mobile/app apps/mobile/components apps/mobile/providers apps/mobile/hooks` → only `app/(auth)/*` and the retired `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart`, `EditScreenInfo`, `Themed`.
- [ ] **Step 4: Commit** `feat(mobile): Settings moves out of the tabs`.
- [ ] **Step 5: Record for the PR** the command Josh runs from `apps/mobile` before merging: `git rm -q "app/(app)/(tabs)/settings.tsx" components/LogEggsModal.tsx components/LogExpenseModal.tsx components/ProductionChart.tsx components/ExpenseChart.tsx`, followed by a commit removing the `settings` `href: null` `Tabs.Screen` line (`chore(mobile): drop retired settings tab route`). If step 3's `logs.tsx` / `expenses.tsx` stubs still exist on the branch, step 3's command applies too.

### Task 14: Simulator check against the mockups

- [ ] **Step 0:** Gallery: the Edit and View pills, the section action and the month-stepper buttons each report a ≥ 44 pt hit area in the Accessibility Inspector.
- [ ] **Step 1:** Build and run on the iPhone 17 simulator (`bunx expo run:ios`; on Xcode 27 the Pods deployment target may need 15.1, uncommitted). Without a FlockNerd test account, check the new kit pieces through the dev gallery and record that signed-in screens could not be checked; with a sign-in, check Flock, Summary (stepper, both Share controls), Notifications (View on a summary link) and Settings (default flock, appearance, sign out cancel) in light and dark at 390 pt, at 320 pt and at the largest accessibility text size against the four mockups and `dark/`, with VoiceOver on the strip, a breed row, the summary headline, a bar row and an unread notification.
- [ ] **Step 2:** Fix real defects in the owning file (commit `fix(mobile): …`), re-run Task 7 Step 4 with the full hex list.
- [ ] **Step 3:** Write the findings (with screenshot paths) to the task report; they go in the PR body.

### Task 15: Open the step-4 PR

- [ ] **Step 0:** `cd apps/web && bun run build`; record the result (compile + TypeScript pass, prerender fails for the missing Clerk key, as in steps 1–3). Re-run the targeted web tests from Tasks 2–4 under both `TZ` values and `bunx tsc --noEmit -p .`.
- [ ] **Step 1:** `git push -u origin redesign/mobile-4-flock-settings`.
- [ ] **Step 2:** Check whether steps 1–3 are merged (`gh pr list --state merged --search "Homestead redesign"`). Do not rebase. Write the body with the Write tool to the scratchpad, then `gh pr create --base main --head redesign/mobile-4-flock-settings --title "Homestead redesign, step 4: Flock, Monthly summary, Notifications, Settings" --body-file <path>`. When steps 1–3 are not all merged, the body opens with "Stacked on step 3 (`redesign/mobile-3-trends-history`): review the commits after `3f0d6a4`; this PR is rebased onto `main` once steps 1–3 merge." The body lists: what changed; `stats.getMonthSummary` (read-only, ownership check, tests) and its recorded input/output additions; the ownership fixes from Tasks 3–4 as a recorded security exception to the write freeze, with their tests; "Claude's calls" from this plan (including the hidden step-5/6/7 controls and the missing privacy-policy URL); verification commands and results; simulator findings; a "Before merging" checklist with the Task 13 deletion command; what Josh should check on a device (Flock for each of his flocks incl. breeds with and without photos, a breed edit and add, Edit flock with an existing photo, the summary for this and last month and a month with no eggs, Share into Messages, a summary notification's View, default flock change then relaunch, appearance, sign out and back in as the same and another account, a zero-flock account, 320 pt and large text).
