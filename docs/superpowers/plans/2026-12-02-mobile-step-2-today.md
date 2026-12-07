# Mobile step 2: current flock, Today, Add expense — Implementation Plan

> **Status (2026-12-07): done.** On `main` (PR #14). The checkboxes below were the writing plan. Live status: [docs/ROADMAP.md](../../ROADMAP.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make logging today's eggs and ticking off chores the first screen of the app, for a flock the user chose, and add expenses from a bottom sheet.

**Architecture:** Three small server changes (date-string input on `createLog`/`createExpense`, `completedAt` on `markComplete`, a new read-only `stats.getDailyTotals`) go through the existing repository → service → router layers. All arithmetic (dates, per-day series, pre-fill, chart, chore selection, amounts, current-flock resolution, undo timing) lives in pure modules with `bun test`. Screens are thin: a `CurrentFlockProvider`, a Today tab built from the step-1 kit plus a few new kit pieces, and an Add sheet on `@gorhom/bottom-sheet`.

**Tech Stack:** Expo SDK 54, Expo Router 6, RN 0.81, React 19.1, tRPC v11 / react-query v5, `@gorhom/bottom-sheet` 5.2.8 (installed, unused), `@react-native-community/datetimepicker`, `expo-haptics`, date-fns 4; web: Next.js, tRPC, Drizzle on Postgres.

**Spec:** `docs/superpowers/specs/2026-12-02-homestead-redesign-design.md` (binding), `docs/redesign/HANDOFF.md` (screens), mockups `docs/redesign/mockups/Today.html`, `Add.html` and `dark/` (markup specs; inline styles carry every value).

**Branch:** `redesign/mobile-2-today`, based on `redesign/homestead-mobile` (step 1, PR #13). PR base = `redesign/homestead-mobile`.

## Global Constraints

- `bun`/`bunx` only. StyleSheet only. Colours only from `useTheme()` in every new or restyled file. The hex check is `nomatch -rnE "#[0-9A-Fa-f]{3,8}\b" <paths>` run in `apps/mobile`, where `nomatch() { grep "$@"; local s=$?; [ "$s" -eq 1 ]; }` (a missing path makes grep exit 2, which fails the check — that's intended). The path list grows task by task:
  - after Task 4: `components/ui app/dev`
  - after Task 5: add `providers hooks components/sheets components/AddFlockModal.tsx`
  - after Task 6: add `components/today "app/(app)/(tabs)/index.tsx" "app/(app)/(tabs)/_layout.tsx"`
  - after Task 8: add `components/EditTaskModal.tsx`
  Each task's verify step runs the list as it stands after that task. Excluded on purpose: legacy screens kept until step 3/4 (`logs.tsx`, `expenses.tsx`, tabs `settings.tsx`, `flocks/[flockId]/*`, `notifications.tsx`) and the two legacy modals `LogEggsModal`/`LogExpenseModal`, which get behaviour fixes only.
- "Today" on mobile always comes from the `useToday()` hook (Task 3/6), which rolls over at local midnight and on resume; never from a value captured once at mount.
- Every save captures its target (flock id, date, values) when it starts and applies its result only to that target. Flock switching is blocked while any egg-log or expense save is in flight: every save calls `beginSave()` as it starts and calls the returned release in a `finally` that covers the request and the refresh after it, so the lock is released exactly once whether the save succeeds or fails.
- "Logged" means a day has at least one log row, even when the total is 0 (logging 0 eggs is allowed). Days are told apart by `hasLogs`, never by `total > 0`.
- No hard-coded sample data from mockups (flock names, breeds, counts, amounts, "J").
- Dates on the wire are `YYYY-MM-DD` strings for calendar days; "today" is the client's local calendar date. Mobile never calls `new Date("YYYY-MM-DD")`; it uses the shared `date-only` helpers.
- New procedures use `[from, to)` date-string ranges. Existing procedures keep their behaviour for the web app (the only permitted changes: `createLog`/`createExpense` also accept a date string; `markComplete` also sets `completedAt`).
- New procedures check the flock belongs to `ctx.session.user.id` and throw `TRPCError({ code: "NOT_FOUND" })` otherwise.
- All egg stats are computed from per-day totals (sum of every log row for that flock and day).
- One yellow (`action`) button per screen or sheet. Cards: surface, 1 px border, radius 20, no shadow. Numbers use `fontVariant: ["tabular-nums"]`. Touch targets ≥ 44 pt. Stroke icons only, no emoji.
- Every interactive control has `accessibilityRole` + `accessibilityLabel`; toggles expose `accessibilityState`; the egg count announces its value when it changes.
- An egg log or expense must not disappear before the server confirms: the form keeps its values and stays open until success; on error it shows a toast and keeps everything.
- Commits as Josh: explicit paths only (never `git add -A`, `git add .`, `git commit -a`), never commit `logs/`, `**/logs/<session-id>/`, `.claude/`, `apps/mobile/ios`. No AI mentions or trailers in commits, code or comments.
- Tests run per file or per folder (`bun test <path>`); no full-suite runs. Mobile type-check: `bunx tsc --noEmit` in `apps/mobile`. Web gate: `cd apps/web && bun run build` (in this worktree it fails at prerender for a missing Clerk key; compile + "Running TypeScript" passing is the bar, as in step 1).
- iPad stays the phone layout in a centred column, max width 640 pt, during steps 1–4.

## Review Focus

1. **Time zones at the day edges.** A user in Auckland logging at 00:30 or in Los Angeles at 23:30 must see the egg on today's bar and in "today already logged"; the stored date must equal the phone's calendar date. Pinned by Task 1's tests under two `TZ` values and Task 3's series tests.
2. **Nothing logged in the last week / brand-new flock / no breeds.** Pre-fill falls back (7-day average → yesterday → 0); target 0 must not divide by zero or show "Infinity%"; bars must not be NaN-height. Pinned in Task 3.
3. **Multiple logs on one day and a second log after "Logged just now".** Today's total is the sum; "Add more" adds to it; the bar and status show the sum. Pinned in Task 3 (series sums) and Task 6 (status derivation).
4. **Chore ticked then navigated away, backgrounded, ticked twice, or edited inside the undo window or while saving.** The completion fires exactly once; undo fires nothing; a pending chore can't be ticked again or edited until its save settles. Pinned in Task 3 (`createChoreCompletions` tests with delayed promises).
5. **Today screen left open across midnight, or resumed the next morning.** New logs use the new day; yesterday's "Logged" state disappears. Pinned in Task 3 (`msUntilNextLocalMidnight`, `logStatus` keyed by day).
6. **Odd amounts in the expense form** (`"12,50"`, `"."`, `"1.234"`, `"0"`, `"  7 "`, `"1e3"`): only positive amounts with ≤ 2 decimals save. Pinned in Task 3 (`parseAmount`).

---

### Task 1: Shared date-only helpers, stats maths, categories and sheet tokens

**Files:**
- Create: `packages/shared/src/date-only.ts`, `packages/shared/src/date-only.test.ts`, `packages/shared/src/stats.ts`, `packages/shared/src/stats.test.ts`
- Modify: `packages/shared/src/index.ts` (export both), `packages/shared/src/constants.ts` (add `expenseCategoryOptions`), `packages/shared/src/theme.ts` (sheet tokens), `packages/shared/src/theme.test.ts`, `packages/shared/package.json` (`"test": "bun test src"`)

**Interfaces:**
- Produces (`@flocknerd/shared`):
  - `type DateOnly = string` (documented `YYYY-MM-DD`)
  - `isDateOnly(value: string): boolean` — strict `^\d{4}-\d{2}-\d{2}$` and a real calendar date (rejects `2026-02-30`).
  - `toDateOnly(date: Date): DateOnly` — the date's **local** calendar day.
  - `todayDateOnly(now?: Date): DateOnly` — `toDateOnly(now ?? new Date())`.
  - `dateOnlyToLocalDate(d: DateOnly): Date` — local midnight of that day.
  - `addDaysDateOnly(d: DateOnly, n: number): DateOnly` — calendar arithmetic, DST-safe.
  - `formatDateOnly(d: DateOnly, pattern: string): string` — date-fns `format` of the local date.
  - `utcTimestampToDateOnly(ts: string): DateOnly | null` — `ts` is a Postgres `timestamp` string `"YYYY-MM-DD HH:mm:ss(.SSS)"` written in UTC; returns the local calendar day of that instant, `null` for empty/invalid.
  - `dailyTarget(breeds: { count: number; averageProduction: number }[]): number` — Σ count × averageProduction.
  - `percentOfTarget(avgPerDay: number, target: number): number | null` — `Math.round(avg / target * 100)`, `null` when `target <= 0`.
  - `expenseCategoryOptions: readonly { value: string; label: string }[]` = `[{value:"feed",label:"Feed"},{value:"suplements",label:"Supplements"},{value:"medication",label:"Medication"},{value:"other",label:"Other"}]` (these are the stored values the web app charts on; `suplements` is the stored spelling).
  - `palette.light.sheet = "#FEF9F6"`, `palette.light.handle = "#D9CEC6"`, `palette.dark.sheet = "#18272E"`, `palette.dark.handle = "#3A525D"`, `palette.light.scrim = "rgba(36,53,61,0.5)"`, `palette.dark.scrim = "rgba(0,0,0,0.6)"` (add the three keys to `Palette`).

- [ ] **Step 1: Write failing tests** in `date-only.test.ts`:

```ts
describe("date-only", () => {
  it("validates real calendar days only", () => {
    expect(isDateOnly("2026-12-02")).toBe(true);
    expect(isDateOnly("2026-02-30")).toBe(false);
    expect(isDateOnly("2026-12-2")).toBe(false);
    expect(isDateOnly("2026-12-02T00:00:00Z")).toBe(false);
  });
  it("uses the local calendar day, not UTC", () => {
    const lateEvening = new Date(2026, 11, 2, 23, 30); // local 23:30
    const justAfterMidnight = new Date(2026, 11, 3, 0, 30);
    expect(toDateOnly(lateEvening)).toBe("2026-12-02");
    expect(toDateOnly(justAfterMidnight)).toBe("2026-12-03");
  });
  it("round-trips through local midnight", () => {
    const d = dateOnlyToLocalDate("2026-03-08");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 8, 0]);
    expect(toDateOnly(d)).toBe("2026-03-08");
  });
  it("adds days across month, year and DST edges", () => {
    expect(addDaysDateOnly("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysDateOnly("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysDateOnly("2026-03-07", 2)).toBe("2026-03-09"); // US DST starts 03-08
    expect(addDaysDateOnly("2026-04-04", 2)).toBe("2026-04-06"); // NZ DST ends 04-05
  });
  it("converts a UTC timestamp to the local day", () => {
    const local = toDateOnly(new Date(Date.UTC(2026, 11, 2, 23, 30)));
    expect(utcTimestampToDateOnly("2026-12-02 23:30:00.000")).toBe(local);
    expect(utcTimestampToDateOnly("")).toBeNull();
    expect(utcTimestampToDateOnly("nope")).toBeNull();
  });
});
```

In `stats.test.ts`: `dailyTarget([{count:4,averageProduction:0.75},{count:6,averageProduction:1.5}])` → `12`; `dailyTarget([])` → `0`; `percentOfTarget(8.3, 12)` → `69`; `percentOfTarget(5, 0)` → `null`. In `theme.test.ts` add: for each scheme, `text`, `textMuted`, `textAccent`, `primary` on `sheet` ≥ 4.5.

- [ ] **Step 2: Run** `cd packages/shared && TZ=America/Los_Angeles bun test src && TZ=Pacific/Auckland bun test src` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** the interfaces above. Build local dates with `new Date(y, m - 1, d)`; never `new Date("YYYY-MM-DD")`. `utcTimestampToDateOnly` parses the parts and uses `Date.UTC`.
- [ ] **Step 4: Run** the Step 2 command (both TZ values) — expect PASS. Also `bunx tsc --noEmit` in `packages/shared` and in `apps/mobile` (palette type change).
- [ ] **Step 5: Commit** `feat(shared): date-only helpers, egg target maths, sheet tokens` with the files above.

### Task 2: Server — date strings in, `completedAt` set, `stats.getDailyTotals`

**Files:**
- Create: `apps/web/src/lib/date-input.ts`, `apps/web/src/lib/date-input.test.ts`
- Modify: `apps/web/src/server/trpc/router/logs.ts:24-37`, `apps/web/src/server/trpc/router/expenses.ts:15-29`, `apps/web/src/services/logs.service.ts:9-40`, `apps/web/src/services/expenses.service.ts:9-40`, `apps/web/src/data/tasks.repository.ts:65-71`, `apps/web/src/data/logs.repository.ts` (add `getDailyTotals`), `apps/web/src/services/stats.service.ts` (add `getDailyTotals`), `apps/web/src/services/flocks.service.ts` (add `assertFlockOwner`), `apps/web/src/server/trpc/router/stats.ts` (add procedure)

**Interfaces:**
- Consumes: `isDateOnly` from `@flocknerd/shared` (add the workspace dependency to `apps/web/package.json` only if it isn't already resolvable; check first).
- Produces:
  - `dateInput = z.union([z.date(), z.string().refine(isDateOnly, "Expected YYYY-MM-DD")])` exported from `date-input.ts`.
  - `toDbDate(value: Date | string): string` — a valid date-only string is returned unchanged; a `Date` keeps today's behaviour (`format(value, "yyyy-MM-dd HH:mm:ss.SSS")`).
  - `utcTimestamp(now: Date): string` — `"YYYY-MM-DD HH:mm:ss.SSS"` in UTC.
  - `logs.createLog` and `expenses.createExpense` inputs: `date: dateInput` (everything else unchanged); services call `toDbDate`.
  - `tasksRepo.markTaskComplete` sets `{ completed: true, completedAt: utcTimestamp(new Date()) }`.
  - `stats.getDailyTotals` — input `z.object({ flockId: z.string(), from: z.string().refine(isDateOnly), to: z.string().refine(isDateOnly) }).refine(v => v.from < v.to)`; output `{ date: string; total: number }[]` ascending by date, one entry per day that has logs, `total` a JS number.
  - `logsRepo.getDailyTotals(dbOrTx, flockId, from, to)` — `select date, sum(count)` where `flockId = ? and date >= from and date < to` group by date order by date asc.
  - `flocksService.assertFlockOwner(flockId: string, userId: string): Promise<void>` — throws `TRPCError NOT_FOUND` when the flock doesn't exist, is deleted, or isn't the user's.

- [ ] **Step 1: Write failing tests** in `date-input.test.ts`: `toDbDate("2026-12-02")` → `"2026-12-02"`; `toDbDate(new Date(2026, 11, 2, 15, 4, 5, 6))` → `"2026-12-02 15:04:05.006"`; `utcTimestamp(new Date(Date.UTC(2026, 11, 2, 23, 30, 0, 5)))` → `"2026-12-02 23:30:00.005"`; `dateInput.safeParse("2026-02-30").success` → `false`; `dateInput.safeParse("2026-12-02").success` → `true`; `dateInput.safeParse(new Date()).success` → `true`.
- [ ] **Step 2: Run** `cd apps/web && TZ=Pacific/Auckland bun test src/lib/date-input.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** the interfaces. `getDailyTotals` in the stats service calls `assertFlockOwner` then the repository and maps `total: Number(row.total)`.
- [ ] **Step 4: Run** the Step 2 command and again with `TZ=America/Los_Angeles` — expect PASS. Then `cd apps/web && bunx tsc --noEmit -p .` (or the build's TypeScript phase) — expect no new errors; then `cd apps/mobile && bunx tsc --noEmit` (router types flow through `@flocknerd/api`).
- [ ] **Step 5: Commit** `feat(api): date-string log and expense input, chore completion time, daily totals`.

### Task 3: Mobile pure logic

**Files:**
- Create: `apps/mobile/lib/currentFlock.ts`, `apps/mobile/lib/today.ts`, `apps/mobile/lib/choreCompletions.ts`, `apps/mobile/lib/amount.ts`, `apps/mobile/lib/logStatus.ts`, `apps/mobile/lib/localDay.ts`, each with a `.test.ts` next to it

**Interfaces:**
- Consumes: Task 1 helpers.
- Produces:
  - `resolveCurrentFlockId(flocks: { id: string }[], defaultFlockId: string | null | undefined, selectedId: string | null): string | null` — selected (if in the list) → default (if in the list) → only → first → `null`.
  - `createSaveLock(onChange: (saving: boolean) => void): { begin(): () => void; saving(): boolean }` — `begin` increments an in-flight count and returns a release function that decrements it **once** (calling it again does nothing); `saving()` is `count > 0`; `onChange` fires when `saving()` flips. `CurrentFlockProvider` (Task 5) is a thin wrapper over it.
  - `type DayRow = { date: DateOnly; total: number }` (what `getDailyTotals` returns: one row per day that has at least one log)
  - `type DayTotal = { date: DateOnly; total: number; hasLogs: boolean }`
  - `buildDailySeries(rows: DayRow[], today: DateOnly, days: number): DayTotal[]` — exactly `days` entries ending with `today`, oldest first; a day present in `rows` gets the summed total and `hasLogs: true` (even when the total is 0), a missing day gets `total: 0, hasLogs: false`.
  - `sevenDayAverage(series8: DayTotal[]): number` — mean of the 7 entries before today (today excluded), unrounded.
  - `prefillCount(series8: DayTotal[]): number` — `Math.round(sevenDayAverage)` if > 0, else yesterday's total, else 0.
  - `type WeekBar = { date: DateOnly; dayLetter: string; value: number; heightRatio: number; isToday: boolean; pending: boolean }`
  - `buildWeekChart(series8: DayTotal[], todayCount: number, target: number): WeekBar[]` — the last 7 entries (6 previous days + today). Today's `value` is today's saved total when today `hasLogs` (`pending: false`, which includes a saved 0), else `todayCount` with `pending: true`. `heightRatio = value / scale` where `scale = max(target, max value, 1)`, so it is always within [0, 1] and never NaN. `dayLetter` = `formatDateOnly(date, "EEEEE")`.
  - `weekPercent(series8: DayTotal[], target: number): number | null` — `percentOfTarget(Σ saved totals of the 7 dates the chart shows (6 previous days + today) / 7, target)`. Uses saved totals only, never the unsaved hero count.
  - `type ChoreTask = { id: string; title: string; dueDate: string; recurrence: string | null; completed: boolean | null; completedAt: string | null }`
  - `type ChoreItem = { task: ChoreTask; state: "overdue" | "due" | "done"; meta: string }`
  - `choresForToday(tasks: ChoreTask[], today: DateOnly): ChoreItem[]` — incomplete tasks whose due day ≤ today, where the due day is `utcTimestampToDateOnly(dueDate)` (`dueDate` is a UTC `timestamp` string such as `"2026-12-03 07:30:00"`, never sliced), overdue first then due, each by due date; then tasks completed today (`utcTimestampToDateOnly(completedAt) === today`). `meta`: overdue → `"Overdue"`; due → recurrence label (`Daily`/`Weekly`/`Monthly`) or `"Today"`; done → `"Done"`.
  - `type CompletionState = "undoable" | "saving"`
  - `type ChoreCompletion = { id: string; flockId: string; recurrence: string }` — captured when the chore is ticked (`recurrence` = `task.recurrence ?? ""`).
  - `createChoreCompletions(opts: { schedule: (fn: () => void, ms: number) => unknown; cancel: (handle: unknown) => void; delayMs: number; commit: (c: ChoreCompletion) => Promise<void>; onChange: (states: Record<string, CompletionState>) => void })` returning `{ tick(c: ChoreCompletion): void; undo(id: string): void; flush(): void; state(id: string): CompletionState | null; settle(id: string): void }`. Entries are keyed by `c.id` and keep the captured `ChoreCompletion` until they leave the map, so a commit never needs to look the chore up again (switching flocks mid-window is safe):
    - `tick` on an unknown id → `"undoable"` and schedules the commit; `tick` on a key that is `"undoable"` behaves like `undo` (tapping the circle again un-ticks); `tick` on `"saving"` does nothing.
    - when the delay fires (or `flush()` runs) an `"undoable"` key moves to `"saving"` and `commit(captured)` runs exactly once with the values captured at tick time.
    - `undo` on `"undoable"` cancels the timer and removes the key; on `"saving"` it does nothing.
    - when `commit` rejects the key is removed (the caller shows the error); when it resolves the key stays `"saving"` until the caller calls `settle(key)` after the refetched task list shows it completed (so the row never flickers back to open).
    - `onChange` gets the full state map after every transition.
  - `type JustLogged = { flockId: string; date: DateOnly; count: number; totalAfter: number }`
  - `type LogStatus = { pill: string; button: string; buttonDisabled: boolean }`
  - `logStatus(input: { flockId: string; today: DateOnly; todayTotal: number; todayHasLogs: boolean; count: number; justLogged: JustLogged | null }): LogStatus` — `justLogged` counts only when its `flockId` and `date` match, `todayHasLogs` is true, and `todayTotal >= justLogged.totalAfter` (so a deletion elsewhere — including deleting a saved 0 — a flock switch or a new day drops it):
    - `justLogged` counts → pill `"Logged just now"`, button `` `Logged ${n} ${n === 1 ? "egg" : "eggs"}` ``, disabled.
    - else `!todayHasLogs` → pill `"Not logged yet"`, button `` `Log ${count} ${count === 1 ? "egg" : "eggs"}` ``, enabled (logging 0 is allowed: it records a day with no eggs).
    - else → pill `` `${todayTotal} logged today` ``, button `` `Add ${count} more` `` when `count > 0` (enabled), else `"Add more"` (disabled).
  - `msUntilNextLocalMidnight(now: Date): number` — milliseconds until the next local 00:00 (correct on DST-change days), in `lib/localDay.ts`.
  - `parseAmount(text: string): number | null` — trims; accepts `^\d+(\.\d{1,2})?$` or `^\.\d{1,2}$`; returns `null` for anything else or ≤ 0.

- [ ] **Step 1: Write failing tests**, one file per module. Required cases:
  - `currentFlock`: selected wins; a selected id not in the list falls through to default; default not in list → only/first; `[]` → `null`. `createSaveLock`: two overlapping saves → `saving()` stays true until both release; a release called twice decrements once; a save whose request fails still releases (the caller's `finally`); `onChange` fires on true→false only once.
  - `today`: `buildDailySeries([{date:"2026-12-01",total:3},{date:"2026-12-01",total:2}], "2026-12-02", 8)` has length 8, ends `{date:"2026-12-02",total:0,hasLogs:false}`, and has `total: 5, hasLogs: true` on `2026-12-01`; a row `{date: today, total: 0}` gives today `hasLogs: true`; `buildWeekChart` treats a saved 0 today as not pending and a missing today as pending; series across a month boundary; `prefillCount` → average case (`[10,8,7,8,8,8,9]` on the 7 days before today → `8`); yesterday fallback (only yesterday has `3`, so the average `3/7` rounds to 0 → `3`); all zero → `0`; `buildWeekChart` with target 12 gives `heightRatio` 10/12 for a 10, today pending with the live count, today not pending once logged, target 0 with all zero values → every ratio `0`; `choresForToday` ordering, a task due tomorrow excluded, a completed task with `completedAt` of yesterday excluded, a completed-today task included as `done`; boundary cases computed from the running `TZ` (build the UTC timestamp of local 23:30 today and of local 00:30 tomorrow, format it as `"YYYY-MM-DD HH:mm:ss"`, and assert the first is due today and the second is excluded); `weekPercent` where the day 7 days ago has 20 and today has 0 saved (the 20 must not count) and an unsaved hero count is ignored.
  - `choreCompletions` (fake scheduler that records callbacks; `commit` returns a promise the test resolves or rejects by hand): tick then fire → commit once, state `"saving"`; tick, tick again → removed, firing does nothing; tick then undo then fire → no commit; tick then flush → commit once and a later fire is a no-op; a second tick and an undo while `"saving"` do nothing and commit is still called once; commit rejects → key removed; commit resolves → still `"saving"` until `settle`; two keys independent; `commit` receives the `{ id, flockId, recurrence }` captured at tick even when the caller's chore list has since changed to another flock's (simulate by ticking, then calling nothing else but the timer).
  - `logStatus`: the three states; singular "egg"; "Add more" disabled at 0; a saved 0 today (`todayHasLogs: true, todayTotal: 0`) gives pill `"0 logged today"`, not "Not logged yet"; `justLogged` for another flock, for yesterday, with `todayTotal` below `totalAfter`, or with `todayHasLogs: false` (the saved 0 was deleted) is ignored.
  - `localDay`: `msUntilNextLocalMidnight(new Date(2026, 11, 2, 23, 59, 30))` → `30000`; at local 00:00:00 → one full day; on the local DST-change day the result lands exactly on the next local midnight (assert `new Date(now.getTime() + ms)` has hours 0 and the next date).
  - `amount`: `"12.5"`→`12.5`, `" 7 "`→`7`, `".5"`→`0.5`, `"0"`→`null`, `"."`→`null`, `"12,50"`→`null`, `"1.234"`→`null`, `"1e3"`→`null`, `""`→`null`.
- [ ] **Step 2: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib` — expect FAIL for the new files.
- [ ] **Step 3: Implement** the modules.
- [ ] **Step 4: Run** `cd apps/mobile && TZ=Pacific/Auckland bun test lib && TZ=America/Los_Angeles bun test lib` — expect PASS.
- [ ] **Step 5: Commit** `feat(mobile): current flock, Today, chore completion and amount logic`.

### Task 4: Kit additions

**Files:**
- Create: `apps/mobile/components/ui/Sheet.tsx`, `apps/mobile/components/ui/UndoToast.tsx`, `apps/mobile/components/ui/ChoreCheckbox.tsx`, `apps/mobile/components/ui/ScreenColumn.tsx`
- Modify: `apps/mobile/components/ui/IconButton.tsx`, `apps/mobile/components/ui/StatStrip.tsx`, `apps/mobile/components/ui/FloatingTabBar.tsx`, `apps/mobile/components/ui/Icon.tsx`, `apps/mobile/components/ui/index.ts`, `apps/mobile/app/dev/ui.tsx`, `apps/mobile/app/_layout.tsx` (mount `BottomSheetModalProvider` inside `GestureHandlerRootView`, above the router `Slot`)

**Interfaces:**
- Consumes: step-1 kit and `useTheme()`; `sheet`, `handle`, `scrim` tokens (Task 1).
- Produces:
  - `Sheet` — `forwardRef<SheetHandle, { title: string; busy?: boolean; onDismiss?: () => void; children: ReactNode; accessibilityLabel?: string }>` with `SheetHandle = { present(): void; dismiss(): void }`. While `busy` is true the sheet cannot be dismissed by any route: the close button is disabled, the backdrop's `pressBehavior` is `"none"`, `enablePanDownToClose` is false, and the Android back button is swallowed (a `BackHandler` listener while presented); `dismiss()` from code still works. `onDismiss` fires after any dismissal. Wraps `BottomSheetModal` with `enableDynamicSizing`, `keyboardBehavior="interactive"`, `android_keyboardInputMode="adjustResize"`, a backdrop in `colors.scrim` that closes on press when not busy, background `colors.sheet`, top radius `radius.sheet` (28), handle 36×5 radius 3 in `colors.handle`, padding `10 20 28` (plus bottom safe-area inset), gap 14, a title row (`type.pushedTitle`, `colors.primary`) and a 44 pt close `IconButton` (`close`, label "Close"). Content goes in a `BottomSheetScrollView`. The sheet sits above the floating tab bar (the modal renders at the root).
  - `UndoToast` — `{ message: string; onUndo: () => void; visible: boolean }`. Positioned absolutely at `bottom: useTabBarInset().barTop + 8`, left/right 16, `hero.bg` fill, `hero.text` text, radius 16, min height 52; an "Undo" text button (44 pt, `colors.action` text, role button, label "Undo"). `accessibilityLiveRegion="polite"`; on show, `AccessibilityInfo.announceForAccessibility(message)`.
  - `ChoreCheckbox` — `{ checked: boolean; onPress: () => void; accessibilityLabel: string; disabled?: boolean }`; 26×26 circle radius 13, open = surface fill + 2 pt `colors.sage` border, checked = `colors.success` fill with a white (`colors.onPrimary` in light / `hero.text`) `check` icon 14 pt stroke 3.5; `hitSlop` 9 so the target is 44 pt; role `checkbox`, `accessibilityState={{ checked, disabled }}`.
  - `ScreenColumn` — `{ children; style? }`: `width: "100%"`, `maxWidth: 640`, `alignSelf: "center"`.
  - `IconButton` gains `disabled?: boolean` (opacity 0.4, no press, `accessibilityState={{ disabled }}`).
  - `StatStrip` values get `adjustsFontSizeToFit` with `minimumFontScale={0.6}` and `numberOfLines={1}`.
  - `TabBarView`: bar gets `maxWidth: 640` and is centred (`alignSelf: "center"` with `left/right` replaced by a centred wrapper) so iPad doesn't stretch it.
  - `FloatingTabBar` `TAB_ICONS` adds `index → "today"`; unknown routes log `console.warn` in `__DEV__` before falling back. It stops reading nothing: base labels come from `options.tabBarAccessibilityLabel ?? title`.
  - `Icon` adds `calendar` (Lucide `Calendar`) and `user` (Lucide `User`).
  - `index.ts` exports `Sheet`, `SheetHandle`, `UndoToast`, `ChoreCheckbox`, `ScreenColumn`.
  - Gallery: a "Sheet" button that presents a demo sheet with a "Busy" toggle inside (to check that close, backdrop and swipe are blocked while busy), an UndoToast toggle, open/checked/disabled ChoreCheckboxes, a disabled IconButton.

- [ ] **Step 1:** Implement the components and changes above.
- [ ] **Step 2: Verify** in `apps/mobile`: `bunx tsc --noEmit` (only the known `ExternalLink.tsx` typed-route error allowed while the leftovers exist), the hex check with the path list for this task (Global Constraints), `bun test lib`, `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear`.
- [ ] **Step 3: Commit** `feat(mobile): sheet, undo toast, chore checkbox, centred column`.

### Task 5: Current flock context, the flock switcher, and safe legacy forms

**Files:**
- Create: `apps/mobile/providers/CurrentFlockProvider.tsx`, `apps/mobile/components/sheets/FlockSwitcherSheet.tsx`, `apps/mobile/hooks/useToday.ts`
- Modify: `apps/mobile/app/(app)/_layout.tsx` (wrap the Stack in `CurrentFlockProvider`), `apps/mobile/app/(app)/(tabs)/logs.tsx:50-84`, `apps/mobile/app/(app)/(tabs)/expenses.tsx:66-88` (use the current flock instead of `flocks?.[0]`), `apps/mobile/components/LogEggsModal.tsx`, `apps/mobile/components/LogExpenseModal.tsx`, `apps/mobile/app/(app)/flocks/[flockId]/index.tsx` (only where it deletes logs, if it does), `apps/mobile/components/AddFlockModal.tsx` (restyle with `useTheme()` and the kit; same props and behaviour)

**Interfaces:**
- Consumes: `resolveCurrentFlockId` (Task 3); `trpc.flocks.getFlocks`, `trpc.auth.getUser({ clerkId: "" })` (returns the DB user incl. `defaultFlock`, `""` when unset); `Sheet` (Task 4).
- Produces:
  - `useCurrentFlock(): { flockId: string | null; flock: { id: string; name: string } | null; flocks: { id: string; name: string }[]; isLoading: boolean; selectFlock(id: string): void; saving: boolean; beginSave(): () => void }` — selection is held in memory (spec: switching changes the context only). `beginSave()` increments an in-flight counter and returns a function that decrements it; while `saving` is true, `selectFlock` is a no-op and the switcher's flock rows are disabled with the meta "Saving…".
  - `useToday(): DateOnly` in `hooks/useToday.ts` — `todayDateOnly()` held in state; re-checked by a timer set from `msUntilNextLocalMidnight` (re-armed each day), when `AppState` becomes `"active"`, and on screen focus (`useFocusEffect` where used in a screen). Every screen and sheet in this step reads "today" from it.
  - `FlockSwitcherSheet` — `forwardRef<SheetHandle, { onOpenFlock(id: string): void; onAddFlock(): void }>`; title "Flocks"; one `Row` per flock (current one shows a `check` trailing icon and `accessibilityState={{ selected: true }}`), tapping a row selects it and dismisses; a final row "Open {flock name}" calls `onOpenFlock(current)`; a final row "Add a flock" calls `onAddFlock`.
  - Legacy forms (`LogEggsModal`, `LogExpenseModal`, still reachable from the Logs/Expenses tabs and the flock screen until step 3/4) become safe without a redesign: they send `date: toDateOnly(date)` (a `DateOnly` string, not a `Date`); they call `beginSave()` when the request starts; they stay open with the submit control busy until the server confirms, then close and reset; on error they keep every value and show the existing error toast; the modal can't be closed while the request is in flight. Every egg-log create or delete path in `apps/mobile` (find them with `grep -rn "createLog.useMutation\|deleteLog.useMutation" apps/mobile/app apps/mobile/components`) also invalidates `stats.getDailyTotals`; every expense create/delete path invalidates `expenses.getExpenses` and `stats.getExpenseStats` as today.

- [ ] **Step 1:** Implement. `logs.tsx` and `expenses.tsx` keep their screens but read the flock from `useCurrentFlock()`.
- [ ] **Step 2: Verify** as in Task 4 Step 2, plus `grep -rn "startOfDay(date)" apps/mobile/components` finds nothing in the two legacy modals.
- [ ] **Step 3: Commit** `feat(mobile): current flock context; legacy log and expense forms keep entries until saved`.

### Task 6: Today — header, hero and logging

**Files:**
- Create: `apps/mobile/components/today/TodayHeader.tsx`, `apps/mobile/components/today/EggHero.tsx`, `apps/mobile/components/today/CountPadSheet.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/index.tsx` (replace the flock list with Today), `apps/mobile/app/(app)/(tabs)/_layout.tsx` (`index` title "Today", `headerShown: false` for it)

**Interfaces:**
- Consumes: `useCurrentFlock`, `useToday`, `FlockSwitcherSheet`, `AddFlockModal`, kit, Task 1/3 helpers incl. `logStatus` and `JustLogged`; `trpc.stats.getDailyTotals({ flockId, from: addDaysDateOnly(today, -7), to: addDaysDateOnly(today, 1) })`; `trpc.flocks.getFlock({ flockId })` (breeds for the target); `trpc.logs.createLog`; `trpc.auth.getUserUnreadNotifications` (badge); Clerk `useUser()` for the avatar initial.
- Produces:
  - `TodayHeader` — props `{ onFlockPress(): void; onBellPress(): void; onAvatarPress(): void; flockName: string; unreadCount: number; initial: string | null }`: date line `formatDateOnly(today, "EEEE, MMMM d")` (13/500 `textAccent`), flock button (44 pt high, `type.screenTitle` in `colors.primary` + `chevronDown` 18), bell `IconButton` with `badge={unreadCount > 0}` and label `Notifications` / `Notifications, ${n} unread`, avatar 44 pt circle `hero.bg` with the initial (`type.stat` size 18) or the `user` icon, label "Settings and account".
  - `EggHero` — props `{ count: number; onChange(n: number): void; onOpenPad(): void; readouts: { yesterday: number; average: number; target: number }; status: LogStatus; onLog(): void; logging: boolean; onAddDetails(): void }`: hero card (`hero.bg`, radius 28, padding 20, gap 12) with "Today's eggs" (14/600) and the status pill (12/500, `hero.inset`, radius 12, padding 4×10); minus/plus as 56 pt `heroInset` IconButtons (minus `disabled` at 0; labels "One fewer egg" / "One more egg"; light haptic on each); the count (`type.heroCount`, tabular-nums) as a pressable with role `adjustable`, `accessibilityValue={{ now: count }}`, increment/decrement actions, label "Today's egg count", opening the pad; `StatStrip variant="hero"` with Yesterday, 7-day avg (one decimal), Target (`tone: "action"`, shows "–" when 0); `PrimaryButton` with the status button label; under it a quiet "Add details" text link (44 pt, `hero.muted`, role link).
  - `CountPadSheet` — `forwardRef<SheetHandle, { value: number; onSubmit(n: number): void }>`: title "Eggs today", a `TextInput` (`keyboardType="number-pad"`, max 3 digits, autofocus, `type.bigNumber`), a `PrimaryButton tone="primary"` "Set" (not yellow: the Today screen's yellow button is Log).
- Behaviour on the Today screen:
  - "Today" comes from `useToday()`. The hero draft is keyed by `${flockId}|${today}`: the count pre-fills once per key from `prefillCount(series)` when today has no logs (`!hasLogs`), else starts at 0. A new key (flock switch — only possible when no save is in flight — or a new day) re-prefills; `justLogged` from another key is ignored by `logStatus`.
  - Log captures `{ flockId, date: today, count, totalBefore: todayTotal }` when it starts and calls `beginSave()`; sends `createLog({ flockId, date, count })`; the button shows `loading` and the count stays until success. On success: `await` invalidation of `stats.getDailyTotals` (so `todayTotal` is fresh), then `justLogged = { flockId, date, count, totalAfter: totalBefore + count }` (the captured values, not the current ones), success haptic, `AccessibilityInfo.announceForAccessibility("Logged N eggs")`; also invalidate `stats.getStats`, `flocks.getFlock`, `logs.getLogs`, `logs.getLogsByFlock`. Changing the count after a log clears `justLogged`. On error: `showErrorToast("Couldn't log eggs. Try again.")`, nothing reset. The save's `beginSave` release runs in `finally`.
  - Header flock press: more than one flock → `FlockSwitcherSheet`; one flock → `router.push("/(app)/flocks/" + id)`. Bell → `/(app)/notifications`. Avatar → the Settings tab.
  - Zero flocks → an empty state card ("Add your first flock" + `PrimaryButton` "Add a flock" opening `AddFlockModal`).
  - Loading → `ActivityIndicator` in `colors.primary`; query error → a card with the message and a "Try again" button calling `refetch`.
  - Content in a `ScrollView` inside `ScreenColumn`, padding `24 20` top/sides plus the safe-area top inset, gap 12, bottom padding `useTabBarInset().contentPaddingBottom`, pull to refresh.

- [ ] **Step 1: Implement** the components and the screen.
- [ ] **Step 2: Verify**: Task 4 Step 2 checks.
- [ ] **Step 3: Commit** `feat(mobile): Today header, egg count and logging`.

### Task 7: Today — "Add details" log sheet

**Files:**
- Create: `apps/mobile/components/sheets/LogDetailsSheet.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/index.tsx` (open it from `onAddDetails`)

**Interfaces:**
- Consumes: `Sheet`, `Chip`, `PrimaryButton`, date-only helpers, `trpc.logs.createLog`; breeds from `getFlock` (`{ id, name, breed }`; chip label = `name || breed`).
- Produces: `LogDetailsSheet` — `forwardRef<SheetHandle, { flockId: string; initialCount: number; breeds: { id: string; name: string | null; breed: string }[]; onLogged(captured: { flockId: string; date: DateOnly; count: number; totalBefore: number }): void; dayTotal(date: DateOnly): number }>`. Fields, styled like `Add.html`: count stepper (44 pt minus/plus `surface` IconButtons around a `type.bigNumber` value, role adjustable); a "Date" row (48 pt, surface, 1 px border, radius 14) with a pill showing `Today, MMM d` or `EEE, MMM d`, opening `DateTimePicker` (`mode="date"`, `maximumDate` today, inline on iOS); breed chips (optional, single select, tap again to clear); "Notes" `TextInput` (48 pt min, multiline). One yellow `PrimaryButton` "Log N eggs". The draft is initialised every time the sheet is presented: count = `initialCount`, date = today (`useToday()`), no breed, empty notes; dismissing without saving discards it (it's a quick form, and the hero keeps its own count). Save captures `{ flockId, date, count, breedId, notes, totalBefore: dayTotal(date) }` when it starts (`dayTotal` is supplied by the Today screen from its cached daily totals; it returns 0 for a date outside the cached range, which only matters for today), calls `beginSave()` and releases it in `finally`, and sends `{ flockId, date, count, breedId?, notes? }` with `date` a `DateOnly`; the `Sheet` is `busy` until the request settles; on success it first `await`s the `stats.getDailyTotals` invalidation, then calls `onLogged` with the captured values, then dismisses and invalidates the other Task 6 queries; on error toast "Couldn't log eggs. Try again." and keeps the values. The callback carries `totalBefore` from the snapshot, so the refresh order cannot double-count.
- On the Today screen, `onLogged` sets `justLogged` with `totalAfter = captured.totalBefore + captured.count` only when `captured.date === today` and `captured.flockId === flockId`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify** as in Task 4 Step 2.
- [ ] **Step 3: Commit** `feat(mobile): add-details sheet for egg logs`.

### Task 8: Today — chores with undo

**Files:**
- Create: `apps/mobile/components/today/ChoresCard.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/index.tsx`, `apps/mobile/components/EditTaskModal.tsx` (restyle with `useTheme()`; props and behaviour unchanged)

**Interfaces:**
- Consumes: `choresForToday`, `createChoreCompletions` (Task 3), `ChoreCheckbox`, `Row`, `Card`, `UndoToast` (Task 4); tasks from `getFlock`; `trpc.tasks.markComplete({ id, recurrence: task.recurrence ?? "" })`.
- Produces: `ChoresCard` — `{ items: ChoreItem[]; states: Record<string, CompletionState>; onToggle(task: ChoreTask): void; onOpen(task: ChoreTask): void }`. Section header (outside the card, padding 0 4): "Chores" (`type.section` in `colors.primary`) and `` `${left} of ${total} left` `` (13, `textAccent`), where undoable/saving chores count as done. Card padded horizontally by `cardX`, one `Row` per item: `leading` = `ChoreCheckbox` (checked for done, undoable or saving; labels `Mark ${title} done` / `${title}, done`; enabled only for open and undoable chores — tapping an undoable one un-ticks it; disabled for saving and done), `title`, `meta` with `metaTone` warm for overdue, accent for due, muted for done, `done` styling for done/undoable/saving, `onPress` opens the edit modal only for open and done chores (undoable/saving rows ignore row presses and say so with `accessibilityHint` "Saving" / "Undo to edit"), last row without divider. Empty list → one muted line "Nothing due today".
- Screen behaviour: one `createChoreCompletions` controller per screen (real `setTimeout`/`clearTimeout`, `delayMs: 4000`, `commit(c)` = `markComplete.mutateAsync({ id: c.id, recurrence: c.recurrence })` followed by `await utils.flocks.getFlock.invalidate()`). Ticking calls `controller.tick({ id: task.id, flockId, recurrence: task.recurrence ?? "" })` and shows `UndoToast` with `` `${title} done` ``; Undo calls `controller.undo`. After a commit resolves, the screen calls `settle(id)` once the refetched task list shows the task completed. On rejection it shows `showErrorToast("Couldn't update the chore.")`. `flush()` runs on unmount and when `AppState` goes to `background`. The edit modal can only open on a chore with no pending state, so it can never save a stale `completed: false` over a completion in progress.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify** as in Task 4 Step 2.
- [ ] **Step 3: Commit** `feat(mobile): today's chores with undo`.

### Task 9: Today — last 7 days

**Files:**
- Create: `apps/mobile/components/today/WeekCard.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/index.tsx`

**Interfaces:**
- Consumes: `buildWeekChart`, `weekPercent`, `dailyTarget`.
- Produces: `WeekCard` — `{ bars: WeekBar[]; percent: number | null }`. Card padding 14×16, gap 10. Header: "Last 7 days" (14/600 `colors.primary`) and `` `${percent}% of breed target` `` (13 `textAccent`), omitted when `percent` is null. A numbers row (13/600 `colors.text`, tabular-nums; today in `colors.warmText`), a 44 pt bars row (gap 10, bars radius 6, fill `colors.sage`, height `heightRatio × 44`, minimum 2 pt for non-zero values; a pending today bar has no fill and a 2 pt dashed `hero.warm` border), and a day-letter row (12 `textMuted`; today `warmText` 600). The whole chart is one accessibility element: label "Last 7 days" and a value listing each day as `EEEE: N` (and "N% of breed target").
- Percent = `weekPercent(series, dailyTarget(breeds))` (the 7 dates the chart shows, saved totals only). The hero's "7-day avg" readout and the pre-fill keep using `sevenDayAverage` (the 7 complete days before today), as the spec defines.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify** as in Task 4 Step 2.
- [ ] **Step 3: Commit** `feat(mobile): last 7 days on Today`.

### Task 10: Add sheet (expense) and the Add button

**Files:**
- Create: `apps/mobile/components/sheets/AddSheet.tsx`, `apps/mobile/providers/AddSheetProvider.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx` (pass `onAdd` to `FloatingTabBar`), `apps/mobile/app/(app)/_layout.tsx` (mount `AddSheetProvider` inside `CurrentFlockProvider`), `apps/mobile/app/dev/ui.tsx` (optional preview)

**Interfaces:**
- Consumes: `Sheet`, `SegmentedControl` (`size="full"`), `Chip`, `PrimaryButton`, `parseAmount`, `expenseCategoryOptions`, `useCurrentFlock`, `trpc.expenses.createExpense`.
- Produces:
  - `useAddSheet(): { open(): void }`.
  - `AddSheet` per `Add.html`: title `` `Add to ${flockName}` ``; `SegmentedControl` with the single option `Expense` (Chore arrives in step 5; no Note); "Amount" label (13/600 `textAccent`) over a row with "$" (Bricolage 32/800 `colors.primary`) and a `TextInput` (`keyboardType="decimal-pad"`, `type.bigNumber`, placeholder "0.00", label "Amount in dollars") on a 2 pt `colors.primary` bottom border; "Category" chips from `expenseCategoryOptions` (default `feed`); "What was it?" input (48 pt, surface, 1 px border, radius 14, padding 0 14, 16 pt text); the Date row as in Task 7; yellow `PrimaryButton` "Save expense", disabled until `parseAmount` returns a number. Draft rules: the draft (amount, category, memo, date) belongs to the flock it was started for. It survives dismiss and reopen for that flock (so a closed sheet doesn't lose a typed amount); it is cleared on a successful save or when the sheet opens for a different flock. The date is stored as `null` meaning "today" until the user picks one, so it follows `useToday()` across midnight; a picked date is kept as picked. Save captures `{ flockId, date: date ?? today, amount, category, memo }` when it starts and calls `beginSave()`, sends `{ flockId, date, amount, category, memo? }` with `date` a `DateOnly`, and the `Sheet` is `busy` until it settles; on success dismisses, resets the form, `showSuccessToast("Expense saved")`, invalidates `expenses.getExpenses`, `stats.getExpenseStats`; on error `showErrorToast("Couldn't save the expense. Try again.")` and keeps the values. With no current flock the Add button opens nothing and shows `showErrorToast("Add a flock first")`.
  - Tab bar Add button label stays "Add expense or chore".

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify** as in Task 4 Step 2.
- [ ] **Step 3: Commit** `feat(mobile): Add sheet for expenses`.

### Task 11: Simulator check against the mockups

- [ ] **Step 1:** Build and run on the iPhone 17 simulator (`bunx expo run:ios`; on Xcode 27 the Pods deployment target may need 15.1, uncommitted). Without a FlockNerd test account, check the screens through the dev gallery and record that signed-in Today could not be checked; if Josh provides a sign-in, check Today in light and dark at 390 pt, at 320 pt (iPhone SE 3rd gen if available) and at the largest accessibility text size against `Today.html` / `dark/Today.html`, and the Add sheet against `Add.html`.
- [ ] **Step 2:** Fix real defects in the owning file (commit `fix(mobile): …`), re-run the Task 4 Step 2 checks (with the full hex path list).
- [ ] **Step 3:** Write the findings (with screenshot paths) to the task report; they go in the PR body.

### Task 12: Open the step-2 PR

- [ ] **Step 0:** Web build `cd apps/web && bun run build`; record the result as in step 1 (compile + TypeScript must pass).
- [ ] **Step 1:** `git push -u origin redesign/mobile-2-today`.
- [ ] **Step 2:** Write the body with the Write tool to the scratchpad, then `gh pr create --base redesign/homestead-mobile --head redesign/mobile-2-today --title "Homestead redesign, step 2: current flock, Today, Add expense" --body-file <path>`. The body lists: what changed; the server changes (date-string inputs, `completedAt`, `getDailyTotals` with an ownership check); the calls this step relies on (in-memory flock switching, expense categories kept to the four stored values while the mockup shows six, "Add details" sheet, chores meta copy "Overdue/Today/Daily…", the "N logged today / Add more" state, count pre-fill rules, undo as delayed commit, single-segment Add sheet); verification commands and results; simulator findings; what Josh should check on a device (log, add more, add details with a past date, tick + undo, tick and leave the app, add expense, switch flock, zero-flock account).
