# Seasonal Egg Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every egg target in FlockNerd follows day length at the flock's location, so a short-day winter reads as normal.

**Architecture:**
- Pure functions in `packages/shared` compute day length, a laying factor, and per-day or range targets from breeds,
  a date and a latitude.
- The latitude comes from the flock's optional ZIP code through a bundled ZIP3 table, with a 40°N default.
- A new `flocks.getFlockLocation` query gives screens the ZIP. Every screen that shows a target switches from the flat
  `dailyTarget` to the seasonal functions.

**Tech Stack:** TypeScript, bun test, Next.js 16 (web), Expo SDK 54 (mobile), tRPC v11, Drizzle on Neon.

**Spec:** `docs/superpowers/specs/2026-12-14-seasonal-egg-target-design.md`

## Global Constraints

- Laying factor: 1.0 at day length ≥ 14 h; `WINTER_FLOOR = 0.1` at ≤ 10 h; linear between.
- Per-bird target = `averageProduction * factor(day)`. No scaling up, no cap. Seasonal target ≤ flat `dailyTarget` always.
- `DEFAULT_LATITUDE = 40`. ZIP is `^\d{5}$` or empty. Unknown prefix → default latitude.
- Season note copy exactly: `Lower for <Month>'s short days` (full month name, e.g. `Lower for February's short days`),
  shown when that day's factor < 0.75.
- Unknown-ZIP note copy exactly: `We couldn't place this ZIP code, so the target uses a general US season.`
- Flock strip label changes from `Daily target` to `Today's target`. Onboarding keeps the label `Daily target`.
- Same day → same target on every screen, web and mobile, phone and wide (iPad) layouts.
- No schema change (`flocknerd_Flock.zip` exists). Always use bun. Targeted tests only. No em dashes in user-facing copy.
- Commits as Josh, no AI mentions or trailers.

## Review Focus

1. Week spanning a factor change: the Today week card percent must sum each day's own target, not today's target × 7.
   The bars share one scale, the week's highest daily target.
2. A flock with no live breeds, or all breeds at rate 0: target 0, percent null, no season note shown beside "—".
3. A ZIP with spaces or a ZIP+4 (`15301-1234`): the form trims, and rejects anything that isn't exactly 5 digits with a
   field error rather than silently saving garbage.
4. Summary for a past month crossing the factor threshold (e.g. March): uses that month's average, and the note uses the
   15th of that month, not today.
5. Polar or extreme latitudes from a bad table entry: `dayLengthHours` clamps to 0–24 and never returns NaN.

---

### Task 1: Season math in `packages/shared`

**Files:**
- Create: `packages/shared/src/season.ts`, `packages/shared/src/season.test.ts`
- Modify: `packages/shared/src/index.ts` (export `./season`)

**Interfaces:**
- Produces:
  - `WINTER_FLOOR = 0.1`, `FULL_LAY_HOURS = 14`, `MIN_LAY_HOURS = 10`, `DEFAULT_LATITUDE = 40`, `SEASON_NOTE_BELOW = 0.75`
  - `dayLengthHours(date: DateOnly, latitude: number): number`
  - `layingFactor(hours: number): number`
  - `seasonalTarget(breeds: { count: number; averageProduction: number }[], date: DateOnly, latitude: number): number`
  - `averageTarget(breeds: same, from: DateOnly, to: DateOnly, latitude: number): number` (mean over `[from, to)`,
    0 when `to <= from`)
  - `weekTargets(breeds: same, dates: DateOnly[], latitude: number): number[]`
  - `seasonNote(date: DateOnly, latitude: number): string | null`

- [ ] **Step 1: Write failing tests** in `season.test.ts`:
  - `dayLengthHours("2026-06-21", 40)` within 0.2 of 15.0; `("2026-12-21", 40)` within 0.2 of 9.3; `("2026-03-20", 0)` and
    `("2026-12-21", 0)` within 0.2 of 12.1.
  - `dayLengthHours("2026-06-21", 80)` is 24 and `("2026-12-21", 80)` is 0 (clamped, not NaN).
  - `layingFactor(15) === 1`, `layingFactor(14) === 1`, `layingFactor(10) === 0.1`, `layingFactor(8) === 0.1`,
    `layingFactor(12)` ≈ 0.55.
  - `seasonalTarget(breeds, "2026-02-15", 40.4) / dailyTarget(breeds)` < 0.4 for `breeds = [{count: 4, averageProduction: 250/365}]`.
  - For every day of 2026 at latitudes 25, 40, 48: `seasonalTarget(...) <= dailyTarget(...) + 1e-9`; equal in late June at 40.
  - `seasonalTarget([], d, 40) === 0`; breeds at rate 0 give 0.
  - `averageTarget(b, "2026-02-01", "2026-03-01", 40)` equals the mean of the 28 `seasonalTarget` values; `averageTarget(b, d, d, 40) === 0`.
  - `seasonNote("2026-02-15", 40.4) === "Lower for February's short days"`; `seasonNote("2026-06-15", 40.4) === null`.

- [ ] **Step 2: Run** `cd packages/shared && bun test src/season.test.ts`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement `season.ts`.** Day length uses the CBM model, because it matches published sunrise tables
  within minutes:

```ts
// doy = day of year (1..366) of the DateOnly, from its Y-M-D parts (no Date timezone conversion).
const theta = 0.2163108 + 2 * Math.atan(0.9671396 * Math.tan(0.0086 * (doy - 186)));
const phi = Math.asin(0.39795 * Math.cos(theta));
const p = 0.8333; // sun's radius + refraction, degrees
const x = (Math.sin(p * Math.PI / 180) + Math.sin(lat * Math.PI / 180) * Math.sin(phi))
  / (Math.cos(lat * Math.PI / 180) * Math.cos(phi));
return 24 - (24 / Math.PI) * Math.acos(Math.min(1, Math.max(-1, x)));
```

  `seasonalTarget` = `dailyTarget(breeds) * layingFactor(dayLengthHours(date, lat))`. The month name for the note comes from
  `formatDateOnly(date, "MMMM")`.

- [ ] **Step 4: Run** the same test command. Expected: PASS. Then `cd packages/shared && bunx tsc --noEmit`. Expected: no errors.

- [ ] **Step 5: Commit** `feat(shared): day-length laying factor and seasonal egg targets`.

### Task 2: ZIP code to latitude

**Files:**
- Create: `scripts/build-zip3-latitudes.ts` (not shipped), `packages/shared/src/zip3-latitudes.ts` (generated),
  `packages/shared/src/location.ts`, `packages/shared/src/location.test.ts`
- Modify: `packages/shared/src/index.ts` (export `./location`)

**Interfaces:**
- Produces:
  - `ZIP3_LATITUDE: Readonly<Record<string, number>>` (3-digit prefix → latitude rounded to 0.1)
  - `normalizeZip(text: string): { ok: true; zip: string } | { ok: false }`: trims; `""` → `{ok: true, zip: ""}`; exactly 5 digits → ok; anything else → not ok
  - `latitudeForZip(zip: string | null | undefined): number | null`: null for empty, malformed or unknown prefix
  - `flockLatitude(zip: string | null | undefined): number`: `latitudeForZip(zip) ?? DEFAULT_LATITUDE`

- [ ] **Step 1: Write the script.**
  - Download the Census 2023 ZCTA gazetteer:
    `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/2023_Gaz_zcta_national.zip`.
  - Read the tab-separated `GEOID` and `INTPTLAT` columns, group by the first 3 digits, and average the latitudes.
  - Write `packages/shared/src/zip3-latitudes.ts` as a sorted object literal with a header comment naming the source and
    date. Run it with `bun scripts/build-zip3-latitudes.ts`, keeping downloads in a temp dir outside the repo.

- [ ] **Step 2: Write failing tests** in `location.test.ts`:
  - `latitudeForZip("15301")` within 0.5 of 40.2.
  - `latitudeForZip("99501")` > 60.
  - `latitudeForZip("33101")` < 27.
  - `latitudeForZip("")`, `(null)`, `("abcde")`, `("1530")` and `("00000")` are all null.
  - `flockLatitude(null) === 40`.
  - `normalizeZip(" 15301 ")` → `{ok: true, zip: "15301"}`.
  - `normalizeZip("15301-1234")` and `normalizeZip("1530")` → `{ok: false}`.
  - `normalizeZip("")` → `{ok: true, zip: ""}`.
  - `Object.keys(ZIP3_LATITUDE).length` > 850.

- [ ] **Step 3: Run** `cd packages/shared && bun test src/location.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement `location.ts`.** Then run the tests. Expected: PASS. Run `bunx tsc --noEmit` as well.

- [ ] **Step 5: Commit** `feat(shared): ZIP code to latitude for seasonal targets`, including the script and generated table.

### Task 3: Save and read the flock's ZIP

**Files:**
- Modify:
  - `apps/web/src/data/flocks.repository.ts` (`updateFlock` data gains `zip?: string`; new `getFlockZip(dbOrTx, flockId, userId)`)
  - `apps/web/src/services/flocks.service.ts` (`updateFlock` passes `zip`; new `getFlockLocation(flockId, userId)`)
  - `apps/web/src/server/trpc/router/flocks.ts` (`updateFlock` input `zip: z.string().regex(/^(\d{5})?$/).optional()`;
    new `getFlockLocation` query)
  - `apps/web/src/actions/flocks.actions.ts` (`updateFlock` input `zip?: string`, same regex check, passes it through)
  - `packages/shared/src/screens/flock.ts` (`flockSavePayload` draft gains `zip: string`; output gains `zip`)
  - `packages/shared/src/screens/refresh.ts` (`RefreshUtils.flocks.getFlockLocation`; `refreshAfterFlockChange`
    also refreshes it for that flock)
  - `apps/web/src/lib/screens/flock-forms.ts` (`FlockFormState` gains `zip`; `flockFormFrom` reads `zip ?? ""`;
    `flockSubmission` returns error `"zip"` when `normalizeZip` fails, else puts the normalized `zip` in the input)
- Test:
  - `apps/web/src/services/flocks.service.test.ts`
  - `packages/shared/src/screens/flock.test.ts`
  - `packages/shared/src/screens/refresh.test.ts` (if present, else the existing test covering `refreshAfterFlockChange`)
  - `apps/web/src/lib/screens/flock-forms.test.ts` (create if missing)

**Interfaces:**
- Consumes: `normalizeZip` (Task 2).
- Produces:
  - tRPC `flocks.getFlockLocation({ flockId }) → { zip: string }`: `""` when unset. Owner-checked like `getFlockBreeds`;
    throws `"Flock not found"` for a flock the user doesn't own.
  - `updateFlock` accepts optional `zip`. When omitted, the stored ZIP is untouched, so the legacy `FlockEditForm` keeps working.
  - `flockSavePayload(draft: { name; description; type; zip }, flock)` returns `{ id, name, description, type, imageUrl, zip }`.
  - `flockSubmission` errors: `"name" | "long" | "zip"`.

- [ ] **Step 1: Write failing tests.**
  - Service: `updateFlock(id, owner, {..., zip: "15301"})` stores it; `getFlockLocation` returns `{zip: "15301"}`;
    a non-owner gets the not-found error. Follow the existing mocking pattern in `flocks.service.test.ts`.
  - Shared `flockSavePayload` carries `zip` through. `refreshAfterFlockChange` cancels and invalidates
    `getFlockLocation` with `{flockId}`.
  - `flockSubmission`:
    - `zip: "15301-1234"` gives `{ok: false, error: "zip"}`.
    - `zip: " 15301 "` gives input `zip: "15301"`.
    - `zip: ""` gives input `zip: ""`.
- [ ] **Step 2: Run** the three test files with `bun test <paths>` from the owning package. Expected: FAIL.
- [ ] **Step 3: Implement** the changes in the files listed above.
- [ ] **Step 4: Run** the same tests. Expected: PASS. Then `cd apps/web && bunx tsc --noEmit` and `cd packages/shared && bunx tsc --noEmit`.
  Shared is expected to be clean. Web is expected to have errors only in `EditFlockDialog.tsx`, where the new `"zip"` error
  reaches handlers typed for `"name" | "long"`. Task 5 fixes those. Mobile callers of `flockSavePayload` fail until Task 6.
  List every remaining error in the report.
- [ ] **Step 5: Commit** `feat: flocks save an optional ZIP code and expose it for seasonal targets`.

### Task 4: Shared screen functions take seasonal targets

**Files:**
- Modify:
  - `packages/shared/src/screens/today.ts`: `weekPercent(series8, targets: number[])`. `targets` aligns with
    `series8.slice(-7)`. The result is `percentOfTarget(sum of logged totals / 7, sum(targets) / 7)`.
  - `packages/shared/src/screens/flock.ts`: `flockStripItems(breeds, today: DateOnly, latitude: number)`, with label
    `Today's target` and value `formatTarget(seasonalTarget(live, today, latitude))`.
  - `packages/shared/src/screens/onboarding.ts`: `onboardingTotals(breeds, today: DateOnly)`. The target is
    `seasonalTarget(live, today, DEFAULT_LATITUDE)`, because onboarding has no ZIP. The label stays `Daily target`.
    `groupFormsTotals`, which calls `onboardingTotals`, also gains a `today: DateOnly` parameter and passes it through.
- Test: `screens/today.test.ts`, `screens/flock.test.ts`, `screens/onboarding.test.ts`, `wide/today.test.ts`. Update the
  `groupFormsTotals` tests for its new parameter.

`buildWeekChart`, `buildTrendBars`, `summaryHeadline`, `summaryShareText`, `summaryChart` and `trendChartA11y` keep their
single-number `target` parameter. Callers pass the seasonal value: the week's max daily target, the window's
`averageTarget`, or the month's `averageTarget`.

**Interfaces:**
- Consumes: `seasonalTarget`, `DEFAULT_LATITUDE` (Task 1).
- Produces: the new signatures above, `groupFormsTotals(..., today: DateOnly)` included.

- [ ] **Step 1: Write failing tests.**
  - `weekPercent`:
    - A 7-day series with totals `[1,1,1,1,1,1,1]` (all `hasLogs`) and targets `[1,1,1,1,1,1,1]` gives 100.
    - Targets `[2,2,2,2,2,2,2]` give 50.
    - Targets `[0,0,0,0,0,0,0]` give null.
    - Totals `[0,0,0,0,0,0,7]` with targets `[1,1,1,1,1,1,1]` give 100. The week is summed, not per-day.
  - `flockStripItems(breeds, "2026-06-21", 40)` third item is `{label: "Today's target", value: formatTarget(dailyTarget(live)), tone: "action"}`.
    In February at 40.4 the value is below the flat value. With no live breeds the value is `—`.
  - `onboardingTotals(breeds, "2026-06-21")` target equals `dailyTarget`. In February it's lower.
  - Update existing tests that call the old signatures.
- [ ] **Step 2: Run** `cd packages/shared && bun test src/screens/today.test.ts src/screens/flock.test.ts src/screens/onboarding.test.ts src/wide`.
  Expected: FAIL on the new cases.
- [ ] **Step 3: Implement** the new signatures.
- [ ] **Step 4: Run** the same tests. Expected: PASS. Run shared `bunx tsc --noEmit`. App callers break until Tasks 5 and 6, which is expected.
- [ ] **Step 5: Commit** `feat(shared): week, flock strip and onboarding targets follow the season`.

### Task 5: Web screens use the seasonal target, and Edit flock gets a ZIP field

**Files:**
- Create: `apps/web/src/components/homestead/ui/useFlockLatitude.ts`. It returns `number | null`: null while loading, else
  `flockLatitude(data.zip)`, and `DEFAULT_LATITUDE` on a query error. It uses `trpc.flocks.getFlockLocation`.
- Modify:
  - `components/homestead/today/TodayScreen.tsx` and `WeekCard.tsx`:
    - Week targets come from `weekTargets(liveBreeds, last7Dates, lat)`.
    - `buildWeekChart` gets `Math.max(...targets)`, and `weekPercent` gets the targets.
    - `seasonNote(today, lat)` is shown under the week meta when the target is above 0.
  - `components/homestead/trends/TrendsScreen.tsx`: target = `averageTarget(liveBreeds, w.from, w.to, lat)`.
  - `components/homestead/summary/SummaryScreen.tsx`:
    - Target = `averageTarget(breeds.filter((b) => !b.deleted), monthStart, firstOfNextMonth, lat)`. The full list,
      deleted breeds included, still feeds the per-breed rows as today.
    - `seasonNote(<month>-15, lat)` goes under the header when the target is above 0.
  - `components/homestead/flock/FlockScreen.tsx` and `FlockStrip.tsx`:
    - `flockStripItems(breeds, today, lat)`.
    - `seasonNote(today, lat)` under the strip when the target is above 0.
  - `components/homestead/onboarding/SummaryStep.tsx`, `FirstEggLogStep.tsx` and `BreedGroupsStep.tsx`:
    `onboardingTotals(breeds, today)` / `groupFormsTotals(..., today)`.
  - `components/homestead/flock/EditFlockDialog.tsx`:
    - A `ZIP code` text field after the description, with `inputMode="numeric"`, `autoComplete="postal-code"` and
      `maxLength={10}`.
    - Field error `Enter a 5-digit ZIP code, or leave it empty.` on `"zip"`.
    - The unknown-ZIP note (Global Constraints copy) under the field when the value is 5 digits and
      `latitudeForZip` is null.
    - Initial value from `getFlockLocation`.
  - Wherever the web screens render their wide layout, it gets the same values, because they share these components.
- While loading, a screen whose latitude is null renders the way it does while breeds are loading.

- [ ] **Step 1: Build check.** Run `cd apps/web && bunx tsc --noEmit`. Expected: the errors from Tasks 3 and 4's signature
  changes, all in these files.
- [ ] **Step 2: Implement** the changes above.
- [ ] **Step 3: Run** `cd apps/web && bunx tsc --noEmit && bun run lint`. Expected: clean. Then run
  `bun test src/lib/screens` plus any component tests touching these screens (`bun test src/components/homestead`).
  Expected: PASS.
- [ ] **Step 4: Commit** `feat(web): seasonal egg targets on every screen, and a ZIP code on Edit flock`.

### Task 6: Mobile screens use the seasonal target, and Edit flock gets a ZIP field

**Files:**
- Create: `apps/mobile/hooks/useFlockLatitude.ts`. Same contract as Task 5's hook, using mobile `trpc`.
- Modify:
  - `apps/mobile/app/(app)/(tabs)/index.tsx`: same week logic as web Today, with the note under the week card.
  - `apps/mobile/app/(app)/(tabs)/trends.tsx`: window `averageTarget`.
  - `apps/mobile/app/(app)/flocks/[flockId]/summary.tsx` and `components/summary/SummaryHero.tsx`: month `averageTarget` over
    live breeds only (`breeds.filter((b) => !b.deleted)`), with the note.
  - `apps/mobile/app/(app)/flocks/[flockId]/index.tsx`: `flockStripItems(breeds, today, lat)`, with the note.
  - `apps/mobile/components/onboarding/SummaryStep.tsx`, `EggLogStep.tsx` and `BreedsStep.tsx`:
    `onboardingTotals(breeds, today)` / `groupFormsTotals(..., today)`.
  - `apps/mobile/app/(app)/flocks/[flockId]/edit.tsx`: a ZIP field with `keyboardType="number-pad"` and
    `textContentType="postalCode"`. It uses the same error and note copy, `normalizeZip` before save, and
    `flockSavePayload` with `zip`.
  - `apps/mobile/lib/{today,trends,summary,flock}.ts`: re-export the new shared functions used.
  - `apps/mobile/app/dev/ui.tsx`: compiles with the new signatures (latitude 40, a fixed date).

- [ ] **Step 1: Build check.** Run `cd apps/mobile && bunx tsc --noEmit`. Expected: errors only in these files.
- [ ] **Step 2: Implement** the changes above.
- [ ] **Step 3: Run** `cd apps/mobile && bunx tsc --noEmit`. Expected: clean. The mobile app has no lint script. Run the
  mobile tests touching these screens (`bun test` on any `*.test.ts(x)` beside them, if present).
- [ ] **Step 4: Commit** `feat(mobile): seasonal egg targets on every screen, and a ZIP code on Edit flock`.
