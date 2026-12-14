# Seasonal egg target: design

## Intent

Josh, December 14, 2026: "Mostly stop acting like you're way under for the day/week if it's February in PA and 5 degrees with
limited light."

FlockNerd compares logged eggs to a daily target. Today the target is the same every day of the year, so every winter the app
says the flock is far behind when the hens are doing what hens do. The target should follow the season, so a normal winter
reads as normal.

## How it works today

- Each breed has `averageProduction`, eggs per bird per day. People enter it as "typical eggs per year" (a number or a range,
  read as its midpoint), stored as that number / 365 (`packages/shared/src/screens/laying-rate.ts`).
- `dailyTarget(breeds)` = sum of `count * averageProduction` over live breeds (`packages/shared/src/stats.ts`). It has no date.
- The target is used by:
  - Today's week card (`weekPercent`, `buildWeekChart`)
  - Trends (`buildTrendBars` target line and percent)
  - the monthly Summary (`percentOfTarget`, `summaryHeadline`, `summaryChart`, share text)
  - the flock screen's "Daily target" stat (`screens/flock.ts`)
  - onboarding's summary step (`screens/onboarding.ts`)
- These run on web and mobile.

Separate fix, already done: old breeds held weekly numbers read as daily. They were divided by 7 in production on
2026-12-14 (`docs/data-fixes/2026-12-14-breed-weekly-rates.md`).

## Goals

- The target for a day reflects how much daylight that day has where the flock lives.
- A breed's "typical eggs per year" sets its good-season rate. Summer targets are that number / 365, the same as today's flat
  target, and the season only lowers the target from there.
- When the target is lower because of the season, the screen says so in plain words.
- No setup is needed. A flock with no location still gets a sensible seasonal curve.

## Non-goals

- Temperature or weather. Daylight drives laying the most, and day length needs no outside service.
- Learning a flock's own curve from its past logs (approach C). This could be a later add-on.
- A per-flock manual winter window (approach B), which could be a later override.
- Hen age, molt timing, supplemental lighting.
- Southern hemisphere or non-US locations beyond the default curve.

## Anti-goals

- A target that looks precise but surprises people, such as a summer target above one egg per hen.
- Any new required field or extra onboarding step.
- Screens disagreeing: the same day must have the same target on Today, Trends, Summary and the flock screen, on web and
  mobile.

## Approaches considered

- **A. Daylight curve from the flock's latitude (chosen by Josh).** Automatic, works for every flock, explains itself. Ignores
  cold snaps.
- B. User-set winter window per flock. Predictable, but needs setup most people won't do.
- C. Learn from the flock's own past year. Most accurate when there's data, useless for new or patchy loggers.

## Design

### Day length

`dayLengthHours(date: DateOnly, latitude: number): number` in `packages/shared`. Standard astronomical day length (sunrise to
sunset, including the sun's radius and refraction, the usual -0.833 degree altitude) for the date's day of year. Clamp to 0–24
for polar latitudes.

### Laying factor

`layingFactor(hours)` maps day length to the share of peak laying:

- 14 hours or more: 1.0
- 10 hours or less: `WINTER_FLOOR` (0.1). Some hens lay a little all winter.
- In between: linear from `WINTER_FLOOR` at 10 hours to 1.0 at 14 hours.

The constants are exported so they can be tuned in one place.

### Seasonal target

A breed's per-bird target on a day is `averageProduction * factor(day)`. Nothing is scaled up or capped. `averageProduction`
is at most 1.0, because input is capped at 366 a year.

*Design call, made after the builder check.* An earlier draft scaled the curve up so a year summed to the breed's yearly
number. At 40°N that makes a 250-a-year breed's summer target about 1.19 eggs per hen, which is impossible. A cap would then
throw most of the scaling away. Published breed numbers describe a good laying year, often with added light, so treating
them as the good-season rate is closer to what people mean. It also meets the goal directly: winter lowers the target, and
summer stays where it is now. The cost is that a year's targets add up to less than the typed number, for example about
60% of it at 40°N. Nothing on screen shows a yearly target, so nothing visibly contradicts it.

New shared functions, in a new `packages/shared/src/season.ts`:

- `seasonalTarget(breeds, date, latitude): number`: the flock target for one day.
- `averageTarget(breeds, from, to, latitude): number`: the mean daily target over a date range, inclusive of `from` and
  exclusive of `to`, matching the trends window.
- `seasonNote(date, latitude): string | null`: `"Lower for <Month>'s short days"` when that day's factor is below 0.75, else
  null. Today and the flock screen pass today. Summary passes the 15th of its month.

`dailyTarget` stays as the flat, non-seasonal sum, for anything that truly wants "a typical day".

### Where the seasonal target is used

| Screen | Target used |
|---|---|
| Today week card | The percent is logged eggs over the sum of the 7 days' own targets. The bars keep one shared height scale (the week's highest daily target); they show no per-bar target marker today, and that doesn't change. |
| Trends | The window's `averageTarget` drives the single target line and the percent. The chart stays one flat line for v1 (design call): the percent stays honest, and a curved target line is a later change if wanted. |
| Summary (month) | `averageTarget` over the days the summary covers (its `[from, to)`: the whole month for a past month, 1st through today for the current one, so it compares like with like against `avgPerDay`), in the headline, chart (one flat line), percent and share text. |
| Flock screen stat | Renamed "Today's target", showing `seasonalTarget` for today. |
| Onboarding summary | `seasonalTarget` for today. |

The iPad layouts in `packages/shared/src/wide/` (today, trends, summary, flock) are in scope and use the same functions.

"Today" is the user's local day, as the screens already compute it (`useToday` / `local-day`). The Today week card keeps its
current 7-day window.

`seasonNote` shows under the target wherever a target is shown as text: the Today week card, the flock screen stat, and the
Summary header. Trends doesn't show it.

### Location

- The flock already has a `zip` column (varchar, default ''). It's nearly always empty: 1 of 18 flocks in production has one.
- Add an optional "ZIP code" field to Edit flock on web and mobile: 5 digits, or empty. Add it to the update input and
  service.
- `latitudeForZip(zip: string | null): number | null` uses a bundled table of US ZIP3 prefix to latitude, rounded to 0.1
  degree. It's generated once from the Census ZCTA gazetteer (public domain) and committed as a TS module. ZIP3 is enough:
  day length changes little within one prefix.
- With no ZIP, or an unknown one, the target uses `DEFAULT_LATITUDE = 40` (middle of the continental US).
- No service, repository or tRPC procedure reads or writes `zip` today; only the schema and the legacy `AddFlockButton` touch it.
  Add `zip` to the flock get queries' results and to the `updateFlock` input (optional string, `^\d{5}$` or empty) on the
  web server, so web and mobile share it. No schema change.
- An unknown ZIP (valid format, prefix not in the table) still saves. Below the field, Edit flock shows "We couldn't place this
  ZIP code, so the target uses a general US season." (design call).

### Tests

Shared unit tests (bun test):
- Day length at 40°N is about 15.0 hours on the June solstice and about 9.3 on the December solstice. It's about 12 hours at
  the equator year-round.
- A PA latitude (40.4) in mid-February gives a factor under 0.4, with a season note.
- At 14 hours or more of daylight the target equals the flat `dailyTarget`. It's never above it.
- `latitudeForZip`: "15301" gives about 40.2, "" and "00000" give null, and the default is used.
- Week percent with seasonal targets: a February week at its seasonal target reads 100%.

The existing screen tests that pass a flat target get updated to the new signatures.

## Left to the builder

- How the latitude is threaded through each screen's props, as long as every screen uses the shared functions.
- The ZIP field's exact placement in Edit flock, following the existing form patterns.
- Gazetteer download and conversion script (kept under `scripts/`, not shipped).

## Rollout

- Web deploys with the merge.
- Mobile needs a new build. Until then, the TestFlight build keeps the flat target (now with corrected breed rates).
