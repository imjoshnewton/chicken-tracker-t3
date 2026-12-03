# Mobile step 3: Trends and History — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Trends and History tabs for the current flock, and retire the old Logs and Expenses tabs.

**Architecture:** Four new read-only procedures (`stats.getBreedRates`, `stats.getRangeExpenses`, `logs.getFlockLogPage`, `expenses.getFlockExpensePage`) go through repository → service → router, each with an ownership check and service tests against a stubbed repository. Trends also reads the existing step-2 `stats.getDailyTotals`. The maths (range windows, buckets, best day, breed rows, per dozen, lay rate, the History k-way merge, week groups, month strip) lives in pure modules with `bun test`. Screens are thin and reuse the step-1/2 kit. Every save and delete refreshes through one shared helper that cancels in-flight reads before invalidating.

**Tech Stack:** Expo SDK 54, Expo Router 6, RN 0.81, React 19.1, tRPC v11 / react-query v5 (`useInfiniteQuery`), `react-native-gesture-handler` `Swipeable` (as the Logs tab uses now), `expo-haptics`, date-fns 4; web: Next.js 16, tRPC v11, Drizzle on Postgres.

**Spec:** `docs/superpowers/specs/2026-12-02-homestead-redesign-design.md` (binding), `docs/redesign/HANDOFF.md` (Trends, History, Calculations, Navigation, Design rules), mockups `docs/redesign/mockups/Trends.html`, `History.html` and `dark/` (markup specs; inline styles carry every value).

**Branch:** `redesign/mobile-3-trends-history`, based on `redesign/mobile-2-today` (step 2). PR base = `redesign/mobile-2-today`.

## Claude's calls (for Josh to confirm; repeated in the PR body)

- **Tab bar after this step:** Today, Trends, History, Settings. Settings leaves the tabs in step 4 with its replacement screen, so step 3 shows four tabs (inactive labels hidden, per `tabLayoutFor`).
- **Logs/Expenses retired, not deleted by the agent:** the hook blocks `rm`, so `logs.tsx` and `expenses.tsx` become two-line `<Redirect>` stubs to History, declared with `href: null`, and the floating bar skips hidden routes. Josh deletes them before merging (command in the PR), then the two `Tabs.Screen` lines are removed in a follow-up commit. Nothing else the old tabs did is lost: logging is on Today, adding an expense is in the Add sheet, delete moves to History. The old tabs listed every flock; History is the current flock only (spec).
- **Legacy modals and charts stay until step 4:** `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart` are still used by the Flock screen, which step 4 replaces; they are deleted with it. In this step they only switch to the shared refresh helpers.
- **Trends ranges** are relative to the client's today and include it: `[today − (N − 1), today + 1)` with N = 7, 30, 90, 365. Default 30d (the mockup), held in screen state. Bars: one per day for 7d/30d, 3-day buckets for 90d (30 bars), 7-day buckets for 1y (newest bucket ends today; the oldest is the 1-day remainder). A bucket's bar is its eggs a day, so the target line applies to every range.
- **Trends data:** chart, total, average and best day from `stats.getDailyTotals` (already `[from, to)`); Spent and per dozen from new `stats.getRangeExpenses`; eggs per breed from new `stats.getBreedRates`; breed names, counts, target and birds from new `flocks.getFlockBreeds({ flockId, includeDeleted: true })` (target and birds use its non-deleted rows). `flocks.getFlock` filters deleted breeds out and stays unchanged; History's breed labels also come from `getFlockBreeds`, so a log from a deleted breed keeps its name. `getStats`/`getExpenseStats`/`getBreedStats` (named in the handoff) are not used: their ranges are inclusive, whole-month or fixed-week.
- **Breed rows:** every non-deleted breed (even at 0), a deleted breed only if it laid in the range, and "Unattributed" (no breed or an unknown breed id) when > 0, last. Bar = eggs a day on a shared scale `max over rows of max(eggs a day, count × averageProduction)`, which reproduces the mockup's widths. Colours cycle `hero.warm`, `primary`, `chartAlt`; Unattributed uses `sage`.
- **History month strip** is the current calendar month of today, from `stats.getDailyTotals` and `stats.getRangeExpenses` over `[first of month, first of next month)`; no extra procedure (`getMonthSummary` stays in step 4).
- **History weeks start on Monday** (the mockup puts Mon Nov 30 in "This week" and Sun Nov 29 in "Last week"). Titles: "This week", "Last week", then `MMM d – d` / `MMM d – MMM d` (with `, yyyy` when not today's year). A week's total shows only once the whole week is loaded.
- **History rows** are single entries (one row per log or expense, as delete is per entry). Egg meta: `EEE, MMM d` plus ` · {breed}` when the log has one (the mockup's "2 from Easter Eggers" needs per-breed counts the model doesn't have). Expense title: memo, else the category label. The footer reads "Swipe a row to delete" (edit arrives in step 5).
- **Flock name** in the Trends and History headers behaves like Today's (switcher with more than one flock, else the Flock screen).
- **Delete ownership (exception to the write freeze, also recorded in the spec's Decisions):** `logs.deleteLog` and `expenses.deleteExpense` today delete any id for any signed-in user. History exposes them, so step 3 makes them delete only an entry whose flock belongs to the server-resolved user (`NOT_FOUND` otherwise). Client inputs are unchanged; the web server actions pass the current user.
- **Money:** whole dollars in stat cards, strips and week totals (`$71`); exact in rows (`$29`, `$12.50`); per dozen always two decimals (`$3.43`).

## Global Constraints

- `bun`/`bunx` only. StyleSheet only. Colours only from `useTheme()` in every new or restyled file. The hex check is `nomatch -rnE "#[0-9A-Fa-f]{3,8}\b" <paths>` run in `apps/mobile`, where `nomatch() { grep "$@"; local s=$?; [ "$s" -eq 1 ]; }` (a missing path makes grep exit 2, which fails the check — that's intended). The path list grows task by task:
  - Tasks 1–7 (step 2's final list): `components/ui app/dev providers hooks components/sheets components/AddFlockModal.tsx components/today "app/(app)/(tabs)/index.tsx" "app/(app)/(tabs)/_layout.tsx" components/EditTaskModal.tsx`
  - after Task 8: add `components/trends "app/(app)/(tabs)/trends.tsx"`
  - after Task 9: add `components/history "app/(app)/(tabs)/history.tsx"`
  - after Task 10: add `"app/(app)/(tabs)/logs.tsx" "app/(app)/(tabs)/expenses.tsx"` (the stubs)
  Each task's verify step runs the list as it stands after that task. Excluded on purpose (step 4): tabs `settings.tsx`, `flocks/[flockId]/*`, `notifications.tsx`, `LogEggsModal`, `LogExpenseModal`, `ProductionChart`, `ExpenseChart`.
- "Today" on mobile comes from `useTodayOnFocus()` in tab screens and `useToday()` elsewhere (`hooks/useToday.ts`); never a value captured once at mount. Every range input is derived from it on render.
- Dates on the wire are `YYYY-MM-DD` strings. Mobile never calls `new Date("YYYY-MM-DD")`; it uses the `@flocknerd/shared` date-only helpers. New procedures take `[from, to)` ranges; existing procedures keep their behaviour, with one recorded exception: `deleteLog`/`deleteExpense` gain the ownership check (Task 3).
- New procedures call `flocksService.assertFlockOwner(flockId, ctx.session.user.id)` before any repository read (throws `TRPCError NOT_FOUND`), and have service tests with a stubbed repository in the style of `apps/web/src/services/flocks.service.test.ts`.
- All egg stats come from per-day totals. Average a day = eggs in range / calendar days in range. Daily target = Σ count × averageProduction over non-deleted breeds. % of target = avg / target. Lay rate = avg / total birds. Per dozen = spent / (eggs / 12), a dash ("–") when there are no eggs.
- Never show a guessed value while loading: a value whose inputs are still loading shows a loading indicator, not 0 or "–". Target is `number | null` (null = not loaded); "–" means a real zero denominator. No NaN, Infinity or negative bar sizes.
- Every screen has loading (`ActivityIndicator` in `colors.primary`), error with a "Try again" button that refetches, and zero-flock ("Add your first flock" + `AddFlockModal`) states.
- Save and delete discipline: capture the target (flock id, date, entry id) at tap; guard with a synchronous in-flight ref that lives as long as the screen (for History deletes, one `createDeleteRunner` held in a ref, keyed `${kind}:${id}`, Task 5); call `beginSave()` when the request starts and release it exactly once in a `finally` that covers the request and the refresh after it; nothing disappears before the server confirms; on error show a toast and keep everything. Deletes ask first with the Logs tab's alert ("Delete Log" / `Delete ${count} egg log from ${MMM d}?`; "Delete Expense" / `Delete ${amount} expense?`; buttons Cancel / Delete destructive).
- After any egg-log create, edit or delete call `refreshAfterLog(utils, flockId, date)`; after any expense create, edit or delete call `refreshAfterExpense(utils)` (Task 6). Both cancel and refresh both History page queries, the Trends reads and the month strip (spec: "after a create, edit or delete, both queries are invalidated"). No call site invalidates log or expense queries by hand.
- Sheets render in a portal: a sheet component reads context (`useCurrentFlock`, `useToday`, theme) in its own body; parents pass plain props.
- One yellow (`action`) button per screen; Trends and History have none. Cards: surface, 1 px border, radius 20 (Trends chart card 24), no shadow. Numbers use `fontVariant: ["tabular-nums"]`. Touch targets ≥ 44 pt. Stroke icons only, no emoji.
- Every interactive control has `accessibilityRole` + `accessibilityLabel`; toggles and segments expose `accessibilityState`; each chart is one accessibility element (`accessibilityRole="image"`) with a label and a value; swipe actions are also `accessibilityActions`.
- No hard-coded sample data from mockups (flock names, breeds, counts, amounts, months).
- Commits as Josh: explicit paths only (never `git add -A`, `git add .`, `git commit -a`); never commit `logs/`, `**/logs/<session-id>/`, `.claude/`, `apps/mobile/ios`. No AI mentions or trailers in commits, code or comments. The agent cannot run `rm`/`git rm`; deletions go in the PR for Josh.
- Tests per file or folder, never the full suite. Pure-logic tests run under `TZ=Pacific/Auckland` and `TZ=America/Los_Angeles`. Mobile gate: `bun test lib`, `bunx tsc --noEmit` (only the known `components/ExternalLink.tsx` error), the hex check, `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear` (never into the repo). Web gate: targeted `bun test <file>` and `bunx tsc --noEmit -p .` in `apps/web` (clean today); `bun run build` fails at prerender for lack of a Clerk key in this checkout — environmental, recorded in the PR.
- iPad stays the phone layout in `ScreenColumn` (max 640 pt).

## Review Focus

1. **Same-day ties across pages in History.** A day with more than 25 egg logs and more than 25 expenses, or an expense and a log on the same day split across page boundaries, must come out in one total order (date desc, eggs before expenses, id desc), with no row appearing above one that arrives later, no duplicates when a log added on Today shifts the offset pages, no stall when nothing new is showable, and no fetch loop after a failed page. Pinned by Task 5's `mergeHistory` and `feedStep` tests.
2. **Day and week edges in both time zones.** Range windows that include today, Monday-start weeks across month, year and DST changes, the month strip on Dec 31 / Jan 1 / Feb 28, and a log stored for today showing in "This week". Pinned by Task 1 and Task 4/5 tests under both `TZ` values.
3. **Empty and odd flocks.** No eggs (per dozen "–", no best day, average 0), no breeds or all breeds at count 0 (no target line, lay rate "–"), a deleted breed with eggs, unattributed eggs, no expenses. No NaN widths or heights. Pinned in Task 1 and Task 4.
4. **Partially loaded weeks.** The oldest shown week must not show a total that grows as pages arrive; it shows none until complete. Pinned in Task 5 (`groupByWeek` `complete`).
5. **Deleting a row.** Double tap, a delete then a flock switch, a failed delete (row stays, toast), and a read that started before the delete landing afterwards (the row must not come back; Today, Trends and the month strip must update). Pinned in Task 5 (`createDeleteRunner`, `hiddenDeletes`), Task 6 (`refreshQueries` with a stale in-flight read and the exported query lists) and Task 3 (another user's entry is `NOT_FOUND`).

---

### Task 1: Shared maths, date helpers and tokens

**Files:**
- Modify: `packages/shared/src/stats.ts`, `packages/shared/src/stats.test.ts`, `packages/shared/src/date-only.ts`, `packages/shared/src/date-only.test.ts`, `packages/shared/src/theme.ts`, `packages/shared/src/theme.test.ts`

**Interfaces:**
- Produces (`@flocknerd/shared`):
  - `averagePerDay(total: number, days: number): number` — `0` when `days <= 0`.
  - `perDozen(spent: number, eggs: number): number | null` — `spent / (eggs / 12)`, `null` when `eggs <= 0`.
  - `layRate(avgPerDay: number, birds: number): number | null` — `Math.round(avg / birds * 100)`, `null` when `birds <= 0`.
  - `flockBirds(breeds: { count: number }[]): number` — Σ count (callers pass non-deleted breeds, as for `dailyTarget`).
  - `firstOfMonthDateOnly(d: DateOnly): DateOnly`, `firstOfNextMonthDateOnly(d: DateOnly): DateOnly`, `startOfWeekDateOnly(d: DateOnly): DateOnly` (Monday), `compareDateOnly(a: DateOnly, b: DateOnly): number` (string order).
  - Palette keys: `warmMuted` (light `#F8E9E3`, dark `#40302C`; expense icon badge), `chartHighlight` (light `#385968`, dark `#E9C46A`; best-day bar), `chartAlt` (light `#6F9690`, dark `#6F9690`; third breed bar); `palette.hero.divider = "rgba(255,255,255,0.2)"` (month-strip dividers).

- [ ] **Step 1: Write failing tests.** `stats.test.ts`: `perDozen(71, 248)` ≈ `3.435` (`toBeCloseTo(3.435, 3)`); `perDozen(71, 0)` → `null`; `perDozen(0, 24)` → `0`; `layRate(8.3, 16)` → `52`; `layRate(5, 0)` → `null`; `averagePerDay(248, 30)` ≈ `8.27`; `averagePerDay(5, 0)` → `0`; `flockBirds([{count:6},{count:5},{count:5}])` → `16`. `date-only.test.ts`: `firstOfMonthDateOnly("2026-12-31")` → `"2026-12-01"`; `firstOfNextMonthDateOnly("2026-12-31")` → `"2027-01-01"`; `firstOfNextMonthDateOnly("2028-02-29")` → `"2028-03-01"`; `startOfWeekDateOnly("2026-11-30")` (Mon) → itself; `("2026-11-29")` (Sun) → `"2026-11-23"`; `("2027-01-01")` → `"2026-12-28"`; `("2026-03-09")` → `"2026-03-09"` and `("2026-04-05")` → `"2026-03-30"` (DST weeks). `theme.test.ts`: `warmText` on `warmMuted` and `primary` on `surfaceMuted` ≥ 3 (icon contrast) in both schemes.
- [ ] **Step 2: Run** `cd packages/shared && TZ=America/Los_Angeles bun test src && TZ=Pacific/Auckland bun test src` — expect FAIL.
- [ ] **Step 3: Implement.** Date helpers work on the parsed `y-m-d` parts (week start via `dateOnlyToLocalDate(d).getDay()` and `addDaysDateOnly`), never `new Date("YYYY-MM-DD")`.
- [ ] **Step 4: Run** the Step 2 command — expect PASS; `bunx tsc --noEmit` in `packages/shared` and `apps/mobile` (palette type change) — only the known `ExternalLink.tsx` error in mobile.
- [ ] **Step 5: Commit** `feat(shared): per dozen, lay rate, month and week helpers, chart tokens` with the six files.

### Task 2: Server — `stats.getBreedRates`, `stats.getRangeExpenses`, `flocks.getFlockBreeds`

**Files:**
- Modify: `apps/web/src/lib/date-input.ts`, `apps/web/src/lib/date-input.test.ts`, `apps/web/src/data/logs.repository.ts`, `apps/web/src/data/expenses.repository.ts`, `apps/web/src/services/stats.service.ts`, `apps/web/src/server/trpc/router/stats.ts`, `apps/web/src/data/flocks.repository.ts`, `apps/web/src/services/flocks.service.ts`, `apps/web/src/services/flocks.service.test.ts`, `apps/web/src/server/trpc/router/flocks.ts`
- Create: `apps/web/src/services/stats.service.test.ts`

**Interfaces:**
- Consumes: `isDateOnly`; `flocksService.assertFlockOwner(flockId, userId): Promise<void>`.
- Produces:
  - `dateRangeInput = z.object({ flockId: z.string(), from: z.string().refine(isDateOnly), to: z.string().refine(isDateOnly) }).refine(v => v.from < v.to)` in `date-input.ts`; `stats.getDailyTotals` switches to it (same schema, no behaviour change).
  - `logsRepo.getBreedTotals(dbOrTx, flockId: string, from: string, to: string): Promise<{ breedId: string | null; total: string }[]>` — `sum(count)` grouped by `breedId`, `date >= from and date < to`.
  - `expensesRepo.getCategoryTotals(dbOrTx, flockId: string, from: string, to: string): Promise<{ category: string; total: string | number }[]>` — `sum(amount)` grouped by `category`, same bounds.
  - `statsService.getBreedRates(p: { userId: string; flockId: string; from: string; to: string }): Promise<{ breedId: string | null; total: number }[]>` and `statsService.getRangeExpenses(p): Promise<{ category: string; total: number }[]>` — assert ownership, then read, then `Number(total)`.
  - `stats.getBreedRates` and `stats.getRangeExpenses` queries with input `dateRangeInput`, passing `ctx.session.user.id`.
  - `type FlockBreed = { id: string; label: string; count: number; averageProduction: number; deleted: boolean }` (`label` = `name` when non-empty, else `breed`).
  - `flocksRepo.getFlockBreeds(dbOrTx, flockId: string, includeDeleted: boolean): Promise<{ id: string; name: string | null; breed: string; count: number; averageProduction: number; deleted: boolean }[]>`, ordered by `id`.
  - `flocksService.getFlockBreeds(p: { userId: string; flockId: string; includeDeleted: boolean }): Promise<FlockBreed[]>` — `assertFlockOwner` first, then maps rows to `FlockBreed`.
  - `flocks.getFlockBreeds` query, input `z.object({ flockId: z.string(), includeDeleted: z.boolean().default(false) })`. `flocks.getFlock` is unchanged.

- [ ] **Step 1: Write failing tests.** `date-input.test.ts`: `dateRangeInput.safeParse({flockId:"f",from:"2026-12-01",to:"2026-12-01"}).success` → `false`; `to:"2027-01-01"` → `true`; `from:"2026-02-30"` → `false`. `stats.service.test.ts` (mock `@lib/db`, `@lib/db/utils`, `../data/logs.repository`, `../data/expenses.repository`, `../data/flocks.repository`, and `./flocks.service` with a controllable `assertFlockOwner`): when `assertFlockOwner` rejects with `NOT_FOUND`, `getBreedRates` and `getRangeExpenses` reject with `NOT_FOUND` and neither repository function was called; on success the repository receives `("f1", "2026-11-01", "2026-12-01")` unchanged; `[{breedId:null,total:"7"},{breedId:"b1",total:"12"}]` → `[{breedId:null,total:7},{breedId:"b1",total:12}]`; `[{category:"feed",total:"29.5"}]` → `[{category:"feed",total:29.5}]`. `flocks.service.test.ts` (extend the existing stubs with `getFlockBreeds`): another user's flock → `NOT_FOUND` and the breeds read isn't called; `includeDeleted: true` reaches the repository; rows `{name:"Ruby",breed:"Rhode Island Red",deleted:false}` and `{name:"",breed:"Barred Rock",deleted:true}` → labels `"Ruby"` and `"Barred Rock"`, `deleted` `false`/`true`.
- [ ] **Step 2: Run** `cd apps/web && TZ=Pacific/Auckland bun test src/lib/date-input.test.ts src/services/stats.service.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** the interfaces (Drizzle `gte`/`lt`, as `getDailyTotals`).
- [ ] **Step 4: Run** the Step 2 command, again with `TZ=America/Los_Angeles`, plus `bun test src/services/flocks.service.test.ts` — expect PASS. `cd apps/web && bunx tsc --noEmit -p .` — expect exit 0. `cd apps/mobile && bunx tsc --noEmit` — only the known error.
- [ ] **Step 5: Commit** `feat(api): breed rates, range expenses and flock breeds for Trends and History`.

### Task 3: Server — History pages, and delete only your own entries

**Files:**
- Create: `apps/web/src/lib/page.ts`, `apps/web/src/lib/page.test.ts`, `apps/web/src/services/logs.service.test.ts`, `apps/web/src/services/expenses.service.test.ts`
- Modify: `apps/web/src/data/logs.repository.ts`, `apps/web/src/data/expenses.repository.ts`, `apps/web/src/services/logs.service.ts`, `apps/web/src/services/expenses.service.ts`, `apps/web/src/server/trpc/router/logs.ts`, `apps/web/src/server/trpc/router/expenses.ts`, `apps/web/src/actions/logs.actions.ts`, `apps/web/src/actions/expenses.actions.ts` (the matching one-line exception is already in the spec's Decisions)

**Interfaces:**
- Consumes: `assertFlockOwner`.
- Produces:
  - `PAGE_SIZE = 25`; `toPage<T>(rows: T[], cursor: number, pageSize = PAGE_SIZE): { items: T[]; nextCursor: number | null }` — `rows` were read with `limit pageSize + 1`; `items` = first `pageSize`; `nextCursor` = `cursor + 1` when `rows.length > pageSize`, else `null`.
  - `logsRepo.getFlockLogPage(dbOrTx, flockId: string, offset: number, limit: number): Promise<FlockLogItem[]>` with `type FlockLogItem = { id: string; date: string; count: number; breedId: string | null; notes: string | null }`, ordered `desc(date), desc(id)`.
  - `expensesRepo.getFlockExpensePage(dbOrTx, flockId, offset, limit): Promise<FlockExpenseItem[]>` with `type FlockExpenseItem = { id: string; date: string; amount: number; category: string; memo: string | null }`, same order.
  - `logsService.getFlockLogPage(p: { userId: string; flockId: string; cursor: number }): Promise<{ items: FlockLogItem[]; nextCursor: number | null }>` (offset `cursor * PAGE_SIZE`, limit `PAGE_SIZE + 1`); `expensesService.getFlockExpensePage` likewise.
  - Queries `logs.getFlockLogPage` / `expenses.getFlockExpensePage`, input `z.object({ flockId: z.string(), cursor: z.number().int().min(0).default(0) })` (tRPC infinite-query shape). `getLogs`, `getLogsByFlock`, `getExpenses` unchanged.
  - Delete ownership (the recorded write exception): `logsRepo.deleteLog(dbOrTx, logId: string, userId: string)` and `expensesRepo.deleteExpense(dbOrTx, expenseId: string, userId: string)` delete `where id = ? and flockId in (select id from Flock where userId = ?)` returning the row; `logsService.deleteLog(logId: string, userId: string)` / `expensesService.deleteExpense(expenseId: string, userId: string)` throw `TRPCError({ code: "NOT_FOUND" })` when nothing was deleted (keeping `executeWithRetry`, which must not retry a `TRPCError`). Routers pass `ctx.session.user.id`; inputs stay `{ id }`. The web actions `deleteLog(id)` / `deleteExpense(id)` resolve the user with `currentUsr()` from `@lib/auth` (throw `"Unauthorized"` without one, as `onboarding.actions.ts` does) and pass `user.id`.

- [ ] **Step 1: Write failing tests.** `page.test.ts`: 26 rows, cursor 0 → 25 items, `nextCursor` 1; 25 rows → `nextCursor` null; 0 rows → `{ items: [], nextCursor: null }`; cursor 3 with 26 rows → `nextCursor` 4. `logs.service.test.ts` / `expenses.service.test.ts` (stubbed repo and `assertFlockOwner` as in Task 2): NOT_FOUND propagates and the repository isn't called; cursor 0 → repository called with offset 0, limit 26; cursor 2 → offset 50; 26 stub rows → 25 items and `nextCursor` 3 for cursor 2. Deletes: the repository receives `("l1", "u1")`; it returns the row (own entry) → the service returns it; it returns `[]` (another user's entry, or a missing id) → `NOT_FOUND`, called once (no retry). The other-user case is enforced in SQL, so also add a repository-level check that the generated SQL for `deleteLog`/`deleteExpense` references `userId` (`.toSQL()` on the built query, no database needed).
- [ ] **Step 2: Run** `cd apps/web && bun test src/lib/page.test.ts src/services/logs.service.test.ts src/services/expenses.service.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command — PASS; `bunx tsc --noEmit -p .` in `apps/web` — exit 0; `bunx tsc --noEmit` in `apps/mobile` — only the known error.
- [ ] **Step 5: Commit** `feat(api): current-flock pages for History; deletes check ownership` with the files above.

### Task 4: Mobile pure logic — Trends and money

**Files:**
- Create: `apps/mobile/lib/trends.ts`, `apps/mobile/lib/trends.test.ts`, `apps/mobile/lib/money.ts`, `apps/mobile/lib/money.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers; `DayRow` from `lib/today.ts`; `expenseCategoryOptions`.
- Produces:
  - `formatMoney(amount: number, opts?: { whole?: boolean }): string` — `whole` → rounded dollars (`$71`, `$1,204`); otherwise drop `.00` only (`$29`, `$12.50`). `formatPerDozen(v: number | null): string` — `$3.43`, or `"–"` for null. `formatPerDay(n: number): string` — one decimal (`8.3`). `formatTarget(t: number): string` — integer as is, else one decimal. `categoryLabel(value: string): string` — label from `expenseCategoryOptions`, else the raw value.
  - `type TrendsRange = "7d" | "30d" | "90d" | "1y"`; `TRENDS_RANGE_OPTIONS: { value: TrendsRange; label: string; accessibilityLabel: string }[]` = 7d "7 days", 30d "30 days", 90d "90 days", 1y "1 year".
  - `type TrendsWindow = { from: DateOnly; to: DateOnly; days: number; bucketDays: number }`; `trendsWindow(range: TrendsRange, today: DateOnly): TrendsWindow` — days 7/30/90/365, bucketDays 1/1/3/7, `to = today + 1`, `from = to − days`.
  - `type TrendsSummary = { total: number; avgPerDay: number; bestDay: { date: DateOnly; total: number } | null }`; `trendsSummary(rows: DayRow[], w: TrendsWindow): TrendsSummary` — sums rows inside the window only; best = highest daily total > 0, ties → the most recent day; null when none.
  - `type TrendBar = { start: DateOnly; end: DateOnly; value: number; heightRatio: number; best: boolean }`; `buildTrendBars(rows: DayRow[], w: TrendsWindow, target: number | null, best: DateOnly | null): { bars: TrendBar[]; targetRatio: number | null }` — buckets of `bucketDays` from the newest end (oldest may be shorter, its value averaged over its own days), oldest first; `scale = max(target ?? 0, max value, 1) × 1.1`; `heightRatio = value / scale`; `targetRatio = target / scale` when `target > 0`, else null; `best` on the bucket holding `best`.
  - `trendChartA11y(range: TrendsRange, s: TrendsSummary, target: number | null): { label: string; value: string }` — label `` `Eggs per day for the last ${N}` `` (`7 days`, `30 days`, `90 days`, `year`) plus `` `, against a target of ${formatTarget(t)}` `` when `t > 0`; value `` `${total} eggs, ${avg} a day` `` plus `` `, best day ${n} on ${MMMM d}` `` when there is one.
  - `type BreedInfo = { id: string; label: string; count: number; averageProduction: number; deleted: boolean }` (the `flocks.getFlockBreeds` row, Task 2); `type BreedRateRow = { key: string; label: string; perDay: number; ratio: number; tone: "warm" | "primary" | "alt" | "unattributed" }`; `breedRateRows(rates: { breedId: string | null; total: number }[], breeds: BreedInfo[], days: number): BreedRateRow[]` — rules in "Claude's calls"; label `` `${label} · ${count}` `` (Unattributed: "Unattributed"); sorted by `perDay` desc, Unattributed last; tones cycle warm → primary → alt by position; `ratio` in [0, 1], 0 when the scale is 0.
  - `topCategories(rows: { category: string; total: number }[], n = 2): string` — the `n` largest by total, `categoryLabel` lower-cased, joined ", "; `""` when none.

- [ ] **Step 1: Write failing tests.** Required cases: `trendsWindow("30d","2026-11-30")` → `{from:"2026-11-01",to:"2026-12-01",days:30,bucketDays:1}`; `"1y"` on `"2026-12-31"` → from `"2026-01-01"`; `"7d"` across a DST change has 7 days. `trendsSummary`: rows outside the window ignored; tie 13/13 → later date; all zero → `bestDay` null, avg 0. `buildTrendBars`: 30d → 30 bars; 90d → 30 bars of 3 days; 1y → 53 bars, the first covering 1 day with `value` = that day's total; target 12 with max 13 → `targetRatio` `12 / 14.3` (toBeCloseTo), best bar flagged; target null or 0 → `targetRatio` null; no rows → every ratio 0, none NaN. `breedRateRows` with breeds RIR 6×0.75, Barred Rock 5×0.9, Easter Egger 5 (0.9) and rates 102/84/63 over 30 days → per day 3.4/2.8/2.1, ratios ≈ 0.756/0.622/0.467; a deleted breed with eggs listed, a deleted breed without eggs omitted, a breed at count 0 listed with ratio 0; `null` + unknown id merged into one "Unattributed" row last; no breeds and no rates → `[]`. `formatMoney(71.4,{whole:true})` → `"$71"`, `formatMoney(29)` → `"$29"`, `formatMoney(12.5)` → `"$12.50"`; `formatPerDozen(null)` → `"–"`; `topCategories` with feed 40, other 31, medication 5 → `"feed, other"`; `trendChartA11y` matches the mockup label `"Eggs per day for the last 30 days, against a target of 12"`.
- [ ] **Step 2: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib/trends.test.ts lib/money.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib` — PASS.
- [ ] **Step 5: Commit** `feat(mobile): Trends ranges, bars, breed rates and money formatting`.

### Task 5: Mobile pure logic — History merge, paging, deletes, weeks and month strip

**Files:**
- Create: `apps/mobile/lib/history.ts`, `apps/mobile/lib/history.test.ts`, `apps/mobile/lib/historyFeed.ts`, `apps/mobile/lib/historyFeed.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers, `formatMoney`, `categoryLabel`, `BreedInfo` (Task 4); `InfiniteQueryObserverResult` from `@tanstack/react-query`.
- Produces (`lib/history.ts`):
  - `type HistoryEgg = { id: string; date: DateOnly; count: number; breedId: string | null; notes: string | null }`; `type HistoryExpense = { id: string; date: DateOnly; amount: number; category: string; memo: string | null }`; `type HistoryEntry = ({ kind: "egg" } & HistoryEgg) | ({ kind: "expense" } & HistoryExpense)`; `entryKey(e: HistoryEntry): string` = `` `${kind}:${id}` ``.
  - `compareEntries(a: HistoryEntry, b: HistoryEntry): number` — date desc, then egg (rank 0) before expense (rank 1), then id desc.
  - `type HistoryFilter = "all" | "eggs" | "expenses"`; `type Source<T> = { items: T[]; exhausted: boolean }`.
  - `mergeHistory(eggs: Source<HistoryEgg>, expenses: Source<HistoryExpense>, filter: HistoryFilter): { shown: HistoryEntry[]; needs: "eggs" | "expenses" | null; coveredThrough: DateOnly | null }` — only the filter's sources take part. Items are de-duplicated per source by id (first wins). A row shows only if, for every taking-part source that is not exhausted, that source has a loaded row and its last loaded row sorts at or after the row (`compareEntries(row, last) <= 0`). `needs` = among taking-part, non-exhausted sources, one with no rows, else the one whose last loaded row sorts first; null when all are exhausted. `coveredThrough` = the latest date among those sources' last rows, null when all are exhausted.
  - `type WeekGroup = { weekStart: DateOnly; title: string; eggs: number; spent: number; hasEggs: boolean; hasExpenses: boolean; complete: boolean; entries: HistoryEntry[] }`; `groupByWeek(shown: HistoryEntry[], today: DateOnly, coveredThrough: DateOnly | null): WeekGroup[]` — Monday-start weeks, titles per "Claude's calls"; `complete` = `coveredThrough === null || coveredThrough < weekStart`.
  - `weekSummary(g: WeekGroup): string | null` — null when `!complete`; parts `` `${n} ${n === 1 ? "egg" : "eggs"}` `` when `hasEggs`, `` `${formatMoney(spent, { whole: true })} spent` `` when `hasExpenses`, joined `" · "`.
  - `type HistoryRowView = { key: string; title: string; meta: string; value: string; tone: "egg" | "expense"; accessibilityLabel: string; deleteTitle: string; deleteMessage: string }`; `historyRowView(e: HistoryEntry, breeds: BreedInfo[]): HistoryRowView` (breeds from `getFlockBreeds` with deleted ones, so a deleted breed keeps its label; an unknown id shows no breed) — copy per "Claude's calls" and the Global Constraints' delete alert; label e.g. `"Eggs collected, 8, Monday, November 30"`.
  - `monthStrip(today: DateOnly): { from: DateOnly; to: DateOnly; label: string }` — `[first of month, first of next month)`, label `MMMM`.
- Produces (`lib/historyFeed.ts`; the only owner of History paging and delete bookkeeping):
  - `type PageSnapshot = { pages: number; hasNextPage: boolean; isFetching: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; isError: boolean }`; `snapshotOf(r: InfiniteQueryObserverResult): PageSnapshot` — `pages` = `r.data?.pages.length ?? 0`; the flags as the observer reports them (a failed next page is `isError && fetchMeta direction "forward"` → `isFetchNextPageError`, and keeps the earlier pages).
  - A **successful page** is one where the pending source's `pages` grew past the count recorded when the fetch was issued and `isFetchNextPageError` is false. Row counts are never used to decide success.
  - `type FeedState = { key: string; pending: { source: "eggs" | "expenses"; pagesBefore: number; shownBefore: number; cause: "end" | "auto" } | null; endRequested: boolean; stalled: boolean }`; `initialFeedState(key: string): FeedState` (`key` = `` `${flockId}|${filter}` ``).
  - `type FeedEvent = { type: "observe"; key: string; eggs: PageSnapshot; expenses: PageSnapshot; shown: number; needs: "eggs" | "expenses" | null } | { type: "endReached"; key: string } | { type: "retry"; key: string }`; `feedStep(state: FeedState, e: FeedEvent): { state: FeedState; fetch: "eggs" | "expenses" | null }`. Rules, in order:
    1. `e.key !== state.key` → continue from `initialFeedState(e.key)`: a flock or filter change drops `pending`, `endRequested` and `stalled`; a page that lands later for the old key is never counted.
    2. `endReached` → `endRequested = true`, no fetch. `retry` → `stalled = false`, no fetch (the hook also calls `refetch()` on a query with no data, then observes).
    3. `observe` with `pending`: while the source `isFetchingNextPage` or `isFetching`, wait. A failed page (`isFetchNextPageError`, or `isError` with `pages <= pagesBefore`) → `pending = null`, `stalled = true`, `endRequested = false`; nothing auto-fetches until `retry`. A successful page → `pending = null`; if `shown > shownBefore` stop; else, if `needs`, issue the next fetch at once (`cause: "auto"`): a page that adds nothing showable keeps fetching the limiting source until something shows or both are exhausted. Settled with no growth and no error (a concurrent refetch replaced the pages) → `pending = null` and `endRequested` restored when `cause` was `"end"`.
    4. `observe` without `pending`: nothing when `stalled`, when either source `isFetching` (first page or a concurrent refetch in flight), or when `needs` is null. Otherwise issue `needs` when `endRequested` (consumed: set false when the fetch is issued) or when `shown === 0`.
    Issuing sets `pending = { source: needs, pagesBefore: snapshot[needs].pages, shownBefore: shown, cause }`.
  - `type HiddenDeletes = { flockId: string | null; keys: ReadonlySet<string> }`; `hideDeleted(h: HiddenDeletes, flockId: string, key: string): HiddenDeletes` (another flock starts a fresh set); `hiddenFor(h: HiddenDeletes, flockId: string | null): ReadonlySet<string>` (empty for any other flock, so a flock switch clears them); `releaseHidden(h: HiddenDeletes, flockId: string, refresh: { ok: boolean; loadedKeys: ReadonlySet<string> }): HiddenDeletes` — after a successful refresh, drops the keys no longer loaded; after a failed one, unchanged (the row stays hidden: the server confirmed the delete). Hidden items are removed before `mergeHistory`, so week totals recompute without them.
  - `createDeleteRunner<E extends { key: string }>(deps: { send(e: E): Promise<unknown>; beginSave(): () => void; onConfirmed(e: E): void; refresh(e: E): Promise<unknown>; onError(e: E): void }): { run(e: E): Promise<"done" | "skipped" | "failed">; inFlight(key: string): boolean }` — the synchronous per-key guard for the life of the screen (held in a ref); `run` on a key already in flight returns `"skipped"` without sending; `beginSave()` is called before `send` and released exactly once in `finally` after `refresh`; `onConfirmed` runs after `send` resolves and before `refresh`; a rejected `send` calls `onError` (the row stays); a rejected `refresh` still returns `"done"`.

- [ ] **Step 1: Write failing tests.** Required cases: eggs and expenses on the same day → the egg sorts first, then id desc; eggs exhausted with 3 rows + expenses not exhausted with last row on `2026-11-28` → egg rows dated `2026-11-28` (rank 0 ≤ expense rank) and later show, an egg on `2026-11-27` does not, `needs` = `"expenses"`; 30 egg logs and 30 expenses all on one day, loaded 25 + 25 → only rows ≤ both last rows show, `needs` picks the source whose last row sorts first, and after loading the remaining pages the full 60 come out in `compareEntries` order; a duplicate id across two egg pages shows once; filter `"eggs"` ignores an unloaded expenses source (`needs` never `"expenses"`); both sources empty and exhausted → `shown []`, `needs` null; nothing loaded yet → `shown []`, `needs` set. `groupByWeek` with today `2026-11-30` (Mon): `2026-11-30` → "This week", `2026-11-29` → "Last week", `2026-11-18` → `"Nov 16 – 22"`, `2026-10-28` → `"Oct 26 – Nov 1"`, a 2025 date gets `", 2025"`; last group `complete: false` when `coveredThrough` is inside its week, `true` when before it or null. `weekSummary`: `"8 eggs"`, `"58 eggs · $42 spent"`, `"1 egg"`, null when incomplete. `historyRowView`: egg with breed → meta `"Fri, Nov 27 · Easter Egger"`; expense with empty memo → title `"Feed"`, meta `"Sat, Nov 28 · Feed"`, value `"$29"`; delete message `"Delete 8 egg log from Nov 30?"`. `monthStrip("2026-12-31")` → `{from:"2026-12-01",to:"2027-01-01",label:"December"}`; an egg log whose breed is deleted still shows that breed's label.
- [ ] **Step 1b: Write failing tests** in `historyFeed.test.ts`, driving `feedStep` with snapshots and one real `InfiniteQueryObserver` (`@tanstack/query-core`, `QueryClient` with `retry: false`, page functions that return deferred promises resolved or rejected by hand) to check `snapshotOf`: a failed next page → `isFetchNextPageError` true, earlier pages kept, `feedStep` sets `stalled` and later observes fetch nothing until `retry`, after which an `endReached` + observe fetches `needs` again; a page that adds no showable rows → the limiting source is fetched again on the next observe, repeatedly, until `shown` grows or `needs` is null; `endReached` is consumed by one issued fetch (a second observe issues nothing); a key change while a page is pending → state reset, and the old page landing issues nothing; a concurrent refetch (`isFetching` without `isFetchingNextPage`) → nothing issued while it runs, and a pending `"end"` fetch it superseded is re-requested once it settles. `hiddenDeletes`: hidden key survives a failed refresh, is dropped after a successful refresh that no longer has it, kept if the refresh still has it, and `hiddenFor` another flock is empty. `createDeleteRunner`: two `run`s of the same key before `send` resolves → one `send`, second `"skipped"`; `send` rejects → `"failed"`, `onError` once, `onConfirmed` never, release once; `refresh` rejects → `"done"`, `onConfirmed` once, release once.
- [ ] **Step 2: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib/history.test.ts lib/historyFeed.test.ts` — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib` — PASS.
- [ ] **Step 5: Commit** `feat(mobile): History merge, paging state, delete bookkeeping, week groups and month strip`.

### Task 6: Shared refresh after saves and deletes

**Files:**
- Modify: `apps/mobile/lib/refresh.ts`, `apps/mobile/lib/refresh.test.ts`, `apps/mobile/components/sheets/AddSheet.tsx`, `apps/mobile/components/LogEggsModal.tsx`, `apps/mobile/components/LogExpenseModal.tsx`

**Interfaces:**
- Consumes: `fetchAfterSave`, `totalsRangeFor`, `notQueryFor` (step 2).
- Produces:
  - `type Refreshable = { cancel(): Promise<void>; invalidate(): Promise<void> }`; `refreshQueries(targets: Refreshable[]): Promise<void>` — cancels every target first, then invalidates them all; never rejects.
  - `LOG_CHANGE_QUERIES = ["stats.getDailyTotals", "stats.getStats", "stats.getBreedRates", "stats.getRangeExpenses", "flocks.getFlock", "logs.getLogs", "logs.getLogsByFlock", "logs.getFlockLogPage", "expenses.getFlockExpensePage"] as const` and `EXPENSE_CHANGE_QUERIES = ["expenses.getExpenses", "expenses.getFlockExpensePage", "logs.getFlockLogPage", "stats.getExpenseStats", "stats.getRangeExpenses", "stats.getDailyTotals", "stats.getBreedRates"] as const` — both History page queries, every Trends read and the month strip (`getDailyTotals` + `getRangeExpenses`) on either path.
  - `refreshTargets(utils, paths: readonly string[], skip?: Record<string, (q: { queryKey: readonly unknown[] }) => boolean>): Refreshable[]` — resolves `"router.procedure"` on `utils`; `skip` passes a predicate to that path's cancel and invalidate.
  - `refreshAfterLog(utils, flockId, date): Promise<boolean>` — unchanged contract (exact re-read of `totalsRangeFor(flockId, date)` first), then `refreshQueries(refreshTargets(utils, LOG_CHANGE_QUERIES, { "stats.getDailyTotals": notQueryFor(range) }))` (all of `getDailyTotals` when the re-read failed).
  - `refreshAfterExpense(utils): Promise<void>` — `refreshQueries(refreshTargets(utils, EXPENSE_CHANGE_QUERIES))`.
  - Call sites: `AddSheet` and `LogExpenseModal` await `refreshAfterExpense` inside the save's `try` (before the `finally` that releases `beginSave`); `LogEggsModal` replaces its hand-written invalidations with `refreshAfterLog(utils, flockId, date)`.

- [ ] **Step 1: Write the failing test** in `refresh.test.ts` with a real `QueryClient` (as the existing tests): a read started before the save resolves after `refreshQueries` ran → the query ends invalidated or refetched with the post-save value, never fresh with the pre-save value; a target whose `invalidate` rejects → `refreshQueries` still resolves and the other targets were invalidated; cancel runs on every target before any invalidate (record call order). With a recording fake `utils`: `refreshAfterExpense` cancels then invalidates exactly `EXPENSE_CHANGE_QUERIES`; `refreshAfterLog` re-reads the exact totals range and then touches exactly `LOG_CHANGE_QUERIES`; both lists contain `logs.getFlockLogPage`, `expenses.getFlockExpensePage`, `stats.getDailyTotals`, `stats.getBreedRates` and `stats.getRangeExpenses`.
- [ ] **Step 2: Run** `cd apps/mobile && bun test lib/refresh.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** and update the three call sites. `grep -rn "getExpenses.invalidate\|getExpenseStats.invalidate\|getLogs.invalidate" apps/mobile/components apps/mobile/app` must find only `app/(app)/(tabs)/logs.tsx` / `expenses.tsx` (replaced in Task 10).
- [ ] **Step 4: Verify** in `apps/mobile`: `TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib` (PASS), `bunx tsc --noEmit` (only the known error), the hex check (Tasks 1–7 list), `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear` (succeeds).
- [ ] **Step 5: Commit** `fix(mobile): saves and deletes refresh every screen showing the data`.

### Task 7: Kit additions

**Files:**
- Create: `apps/mobile/components/ui/ScreenHeader.tsx`, `apps/mobile/components/ui/StateCard.tsx`
- Modify: `apps/mobile/components/ui/SegmentedControl.tsx`, `apps/mobile/components/ui/Icon.tsx`, `apps/mobile/components/ui/FloatingTabBar.tsx`, `apps/mobile/lib/tabLayout.ts`, `apps/mobile/lib/tabLayout.test.ts`, `apps/mobile/components/ui/index.ts`, `apps/mobile/app/dev/ui.tsx`, `apps/mobile/app/(app)/(tabs)/index.tsx` (use `StateCard` for its error and zero-flock cards; no behaviour change)

**Interfaces:**
- Produces:
  - `SegmentedControl` options gain `accessibilityLabel?: string`; new `size="fit"`: height 38, radius 19, `paddingHorizontal` 12 (first segment 14), min width 44, label 13/600, `hitSlop={{ top: 3, bottom: 3 }}` as `compact` has (38 + the track's 3 pt padding each side = a 44 pt target); the track keeps surface + 1 px border, radius 22, padding 3.
  - `Icon` adds `egg` (Lucide `Egg`).
  - `ScreenHeader` — `{ title: string; subtitle: string | null; onSubtitlePress?: () => void; subtitleLabel?: string; right?: ReactNode }`: subtitle 13/500 `textAccent` (a 44 pt-high button when `onSubtitlePress`, role button), title `type.screenTitle` `colors.primary` 44 pt high, gap 2; `right` sits beside the title block and wraps below it when they don't fit (`flexWrap`, gap 8), so 320 pt and large text never clip.
  - `StateCard` — `{ message: string; actionLabel?: string; onAction?: () => void; loading?: boolean }`: a `Card` with the message (15, `colors.text`) and a `PrimaryButton tone="primary"`, or an `ActivityIndicator` in `colors.primary` when `loading`.
  - `visibleTabRoutes<T extends { key: string }>(routes: T[], isHidden: (r: T) => boolean): T[]` in `lib/tabLayout.ts`; `FloatingTabBar` drops routes whose `options.tabBarItemStyle` has `display: "none"` (what Expo Router sets for `href: null`), passes the visible count to `tabLayoutFor`, and decides focus by route key, not index.
  - Gallery: fit-size segmented control (check the 44 pt target with the Accessibility Inspector), `ScreenHeader` with a long title and a segmented control at 320 pt, `StateCard` in both states.

- [ ] **Step 1: Write the failing test** in `tabLayout.test.ts`: `visibleTabRoutes` drops hidden routes and keeps order; for the six routes `index, trends, history, settings, logs, expenses` with the last two hidden it returns four, and `tabLayoutFor(390, 4).showInactiveLabels` is `false` (the existing 3-tab cases stay `true`).
- [ ] **Step 2: Run** `cd apps/mobile && bun test lib/tabLayout.test.ts` — expect FAIL; then implement; run again — PASS.
- [ ] **Step 3: Verify** as Task 6 Step 4.
- [ ] **Step 4: Commit** `feat(mobile): screen header, state card, fit segments, hidden tab routes`.

### Task 8: Trends screen

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/trends.tsx`, `apps/mobile/components/trends/TrendChart.tsx`, `apps/mobile/components/trends/TrendStats.tsx`, `apps/mobile/components/trends/BreedRates.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx` (`trends` after `index`: title "Trends", `tabBarAccessibilityLabel` "Trends", `headerShown: false`)

**Interfaces:**
- Consumes: Task 4 functions; `ScreenHeader`, `StateCard`, `SegmentedControl` (`compact`), `Card`, `ScreenColumn`, `FlockSwitcherSheet`, `AddFlockModal`; `useCurrentFlock`, `useTodayOnFocus`; `trpc.stats.getDailyTotals({ flockId, from, to })`, `trpc.stats.getRangeExpenses(same)`, `trpc.stats.getBreedRates(same)`, `trpc.flocks.getFlockBreeds({ flockId, includeDeleted: true })`.
- Produces:
  - `TrendChart` — `{ summary: TrendsSummary; bars: TrendBar[]; targetRatio: number | null; target: number | null; fromLabel: string; toLabel: string; a11y: { label: string; value: string } }`. Card radius 24, padding 18, gap 12. Top row: total (`type.bigNumber`, `colors.primary`) + `` `eggs · ${formatPerDay(avg)} a day` `` (14 `textAccent`), right `` `Target ${formatTarget(target)}` `` (13/600 `warmText`) only when `target > 0`. Bars area 110 pt, gap 3 (2 when more than 40 bars), bar radius 3, fill `sage`, best bar `chartHighlight`, min 2 pt for non-zero values; a 2 pt dashed `hero.warm` line at `targetRatio` when non-null. Footer (12 `textMuted`): `fromLabel` / `` `Best day: ${n} on ${MMM d}` `` (or "No eggs logged" when none) / `toLabel`. The bars area is one element: role image, label and value from `a11y`.
  - `TrendStats` — `{ perDozen: number | null; dozens: number; spent: number; spentNote: string; layRate: number | null }` — three equal cells, gap 8, radius 20, padding 12, gap 2: Per dozen (`hero.bg` fill, `hero.muted` labels, `formatPerDozen`, note `` `${dozens.toFixed(1)} dozen` ``), Spent (`formatMoney(spent, { whole: true })` in `warmText`, note `spentNote` or "No expenses"), Lay rate (`` `${layRate}%` `` or "–" in `colors.primary`, note "per hen a day"); values Bricolage 26/800 with `adjustsFontSizeToFit`.
  - `BreedRates` — `{ rows: BreedRateRow[] }`: card padding 14×16, gap 10, title "By breed, eggs a day" (14/600 `primary`); per row a 14 pt label / 600 value line and an 8 pt `track` bar (radius 4) filled to `ratio` in the tone's colour; each row one accessibility element (`"Rhode Island Red, 6 hens, 3.4 eggs a day"`). Empty → "Add breeds to see eggs by breed" (muted).
- Screen: `ScreenHeader` title "Trends", subtitle `` `${flock.name} · ${birds} ${birds === 1 ? "hen" : "hens"}` `` (pressable as on Today), right = range `SegmentedControl` (`size="compact"`, label "Range", options `TRENDS_RANGE_OPTIONS`). Window from `trendsWindow(range, today)`; all three range queries keyed by it (`enabled: !!flockId`). Target = `dailyTarget(nonDeletedBreeds)` and birds = `flockBirds(nonDeletedBreeds)` once `getFlockBreeds` has data, else null. Each card waits for the queries it needs (chart: totals + breeds; stats: totals + expenses + breeds; breed rates: rates + breeds) and shows `StateCard loading` until then, or `StateCard` with "Couldn't load …" + "Try again" (`refetch`) on error; no `keepPreviousData`, so a range change never shows the old range's numbers. Pull to refresh refetches all four. Layout: `ScrollView` + `ScreenColumn`, padding `28 20` plus the top safe-area inset, gap 14, bottom `useTabBarInset().contentPaddingBottom`. Zero flocks / flock load error / loading as on Today via `StateCard`.

- [ ] **Step 1: Implement** the components and screen.
- [ ] **Step 2: Verify** as Task 6 Step 4 with the hex list after Task 8; in the dev gallery or simulator, compare against `Trends.html` and `dark/Trends.html`.
- [ ] **Step 3: Commit** `feat(mobile): Trends tab`.

### Task 9: History screen with delete

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/history.tsx`, `apps/mobile/hooks/useHistoryFeed.ts`, `apps/mobile/components/history/MonthStrip.tsx`, `apps/mobile/components/history/WeekSection.tsx`, `apps/mobile/components/history/HistoryRow.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx` (`history` after `trends`: title "History", label "History", `headerShown: false`)

**Interfaces:**
- Consumes: Task 5 functions, Task 6 `refreshAfterLog`/`refreshAfterExpense`, Task 7 kit; `trpc.logs.getFlockLogPage.useInfiniteQuery({ flockId }, { initialCursor: 0, getNextPageParam: p => p.nextCursor, enabled: !!flockId })`, same for `expenses.getFlockExpensePage`; `stats.getDailyTotals` / `stats.getRangeExpenses` over `monthStrip(today)`; `flocks.getFlockBreeds({ flockId, includeDeleted: true })` (breed labels, deleted breeds included); `trpc.logs.deleteLog`, `trpc.expenses.deleteExpense`.
- Produces:
  - `useHistoryFeed(flockId: string | null, filter: HistoryFilter, today: DateOnly): { groups: WeekGroup[]; isLoading: boolean; error: boolean; retry(): void; refresh(): Promise<void>; onEndReached(): void; loadingMore: boolean; markDeleted(key: string): void }` — feeds both sources (items = flattened pages, `exhausted` = `!hasNextPage` after the first page) into `mergeHistory`, removes `hiddenFor(hidden, flockId)` keys, then `groupByWeek`. Paging goes only through `feedStep`: the hook keeps a `FeedState` in a ref keyed `` `${flockId}|${filter}` ``, dispatches `observe` (with `snapshotOf` both queries) whenever either result changes, `endReached` from `onEndReached`, `retry` from `retry()`, and calls `fetchNextPage()` on the source `feedStep` returns. `error` is true when a first page failed or `stalled` (the list footer then shows "Couldn't load more" + a "Try again" button calling `retry`). It also exposes `markDeleted(key: string): void` (`hideDeleted` for the current flock) and calls `releaseHidden` when both page queries' `dataUpdatedAt` advance after a delete (ok = neither `isError`), so hidden rows return only if the server still has them.
  - `MonthStrip` — `{ label: string; eggs: number | null; spent: number | null; perDozen: number | null; loading: boolean }`: `hero.bg`, radius 20, padding 12×0, three centred columns separated by 1 px `hero.divider`; labels 12 `hero.muted` (month name, "Spent", "Per dozen"); values Bricolage 20/800 `hero.text` (`` `${eggs} eggs` ``, `formatMoney(spent, { whole: true })`), per dozen in `colors.action` (`formatPerDozen`). One accessibility element: `"November: 248 eggs, $71 spent, $3.43 per dozen"`.
  - `WeekSection` — `{ group: WeekGroup; renderRow(e: HistoryEntry, last: boolean): ReactNode }`: header (padding 0 4) title `type.section` `primary`, right `weekSummary` (13 `textAccent`) when non-null; card padding `0 14`, radius 20.
  - `HistoryRow` — `{ view: HistoryRowView; deleting: boolean; divider: boolean; onDelete(): void }`: 52 pt min height, gap 12; 36 pt round badge (`surfaceMuted` + `primary` `egg` icon, or `warmMuted` + `warmText` `receipt` icon), title 15/600, meta 12 `textMuted`, value Bricolage 20/800 tabular (`primary` / `warmText`); 1 px `divider` border unless last. Wrapped in `Swipeable` with a right action (80 pt, `colors.warmText` fill, `trash` icon in `colors.onPrimary`, label "Delete") that closes the swipe and shows the confirm alert; also `accessibilityActions={[{ name: "delete", label: "Delete" }]}` routed to the same alert. While `deleting`: opacity 0.5, swipe disabled, `accessibilityState={{ busy: true }}`.
- Screen: `ScreenHeader` title "History", subtitle flock name (pressable as on Today), right = `SegmentedControl size="fit"` with All / Eggs / Expenses (label "Show"). Then `MonthStrip`, then a `FlatList` of `WeekSection`s (`onEndReached` → feed, footer spinner while `loadingMore`), then the footer "Swipe a row to delete" (12 `textMuted`, centred) when there are rows. Empty: "Nothing logged yet" / "No egg logs yet" / "No expenses yet" by filter. Delete: one `createDeleteRunner` per screen in a `useRef`, with `send` = haptic + `deleteLog`/`deleteExpense.mutateAsync({ id })`, `beginSave` from `useCurrentFlock`, `onConfirmed` = success haptic + `feed.markDeleted(key)`, `refresh` = `refreshAfterLog(utils, captured.flockId, captured.date)` or `refreshAfterExpense(utils)`, `onError` = `showErrorToast("Couldn't delete. Try again.")` (the row stays). The alert's Delete button calls `run({ key, kind, id, flockId, date })` captured at tap; the row shows `deleting` while `inFlight(key)`. Pull to refresh → `feed.refresh()` plus the two month-strip queries. Loading / error / zero flocks via `StateCard`, layout as Trends.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** as Task 6 Step 4 with the hex list after Task 9; compare against `History.html` and `dark/History.html`.
- [ ] **Step 3: Commit** `feat(mobile): History tab with merged eggs and expenses, delete by swipe`.

### Task 10: Retire the Logs and Expenses tabs

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/logs.tsx`, `apps/mobile/app/(app)/(tabs)/expenses.tsx` (each becomes `export default function …() { return <Redirect href="/(app)/(tabs)/history" />; }`), `apps/mobile/app/(app)/(tabs)/_layout.tsx` (`logs` and `expenses` declared with `options={{ href: null }}` after `settings`; tab order Today, Trends, History, Settings), `apps/mobile/components/ui/FloatingTabBar.tsx` (drop the `logs`/`expenses` icon entries)

**Interfaces:**
- Consumes: `visibleTabRoutes` (Task 7).
- Produces: a four-tab bar; no file in `app/` imports `LogEggsModal`/`LogExpenseModal` except `flocks/[flockId]/index.tsx`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** as Task 6 Step 4 with the full hex list; `grep -rn "LogEggsModal\|LogExpenseModal" apps/mobile/app` → only `flocks/[flockId]/index.tsx`; `grep -rn "constants/Colors" "apps/mobile/app/(app)/(tabs)"` → only `settings.tsx`.
- [ ] **Step 3: Commit** `feat(mobile): Trends and History replace the Logs and Expenses tabs`.
- [ ] **Step 4: Record for the PR** the command Josh runs from `apps/mobile` before merging: `git rm -q "app/(app)/(tabs)/logs.tsx" "app/(app)/(tabs)/expenses.tsx"`, followed by a commit removing the two `href: null` `Tabs.Screen` lines (`chore(mobile): drop retired tab routes`).

### Task 11: Simulator check against the mockups

- [ ] **Step 0:** Gallery: the History filter (`size="fit"`) segments each report a 44 pt hit area in the Accessibility Inspector.
- [ ] **Step 1:** Build and run on the iPhone 17 simulator (`bunx expo run:ios`; on Xcode 27 the Pods deployment target may need 15.1, uncommitted). Without a FlockNerd test account, check `ScreenHeader`, `StateCard` and the fit segmented control through the dev gallery and record that signed-in Trends and History could not be checked; with a sign-in, check both tabs in light and dark at 390 pt, at 320 pt and at the largest accessibility text size against `Trends.html`, `History.html` and `dark/`, every range, every filter, swipe-delete with cancel and confirm, VoiceOver on the chart, the strip and a row.
- [ ] **Step 2:** Fix real defects in the owning file (commit `fix(mobile): …`), re-run Task 6 Step 4 with the full hex list.
- [ ] **Step 3:** Write the findings (with screenshot paths) to the task report; they go in the PR body.

### Task 12: Open the step-3 PR

- [ ] **Step 0:** `cd apps/web && bun run build`; record the result (compile + TypeScript pass, prerender fails for the missing Clerk key, as in steps 1–2). Re-run the targeted web tests from Tasks 2–3 and `bunx tsc --noEmit -p .`.
- [ ] **Step 1:** `git push -u origin redesign/mobile-3-trends-history`.
- [ ] **Step 2:** Write the body with the Write tool to the scratchpad, then `gh pr create --base redesign/mobile-2-today --head redesign/mobile-3-trends-history --title "Homestead redesign, step 3: Trends and History" --body-file <path>`. The body lists: what changed; the four new read-only procedures (each with an ownership check and tests); "Claude's calls" from this plan; the delete-ownership fix to `logs.deleteLog` / `expenses.deleteExpense` (and the web actions) as a recorded security exception to the write freeze, with its tests; verification commands and results; simulator findings; a "Before merging" checklist with the Task 10 deletion command; what Josh should check on a device (each range, best day and target line, breeds incl. unattributed, month strip, filters, scrolling far back, swipe-delete an egg log and an expense then look at Today and Trends, delete with no signal, a flock switch, a zero-flock account).
