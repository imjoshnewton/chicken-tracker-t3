# FlockNerd redesign (mobile, web and iPad): handoff for Claude Code

Branch: `redesign/homestead-mobile`. Do all of this work on this branch and open a PR into `main` when a phase is done. Do not commit to `main`.

This branch currently adds design material only. No app behaviour has changed yet.

## What you are building

A redesign of `apps/mobile` (Expo SDK 54, Expo Router, Clerk, tRPC) in the "Homestead" direction: the existing FlockNerd palette, a new type pairing, and a new structure built around a Today screen.

The current app is the web app ported screen for screen. The redesign changes the structure so the daily job (log today's eggs, tick off chores) is the first thing on screen.

## What is on this branch

| Path | What it is |
|---|---|
| `docs/redesign/HANDOFF.md` | This file |
| `docs/redesign/mockups/wide/*.html` | Web and iPad layouts for all eleven screens. These are fluid pages, not fixed frames |
| `docs/redesign/mockups/dark/*.html` | The same screens in dark mode |
| `docs/redesign/mockups/*.html` | One file per screen. Read them as markup specs: every size, colour, radius and gap is in the inline `style` attributes. They are fixed 390 x 844 frames |
| `apps/mobile/constants/theme.ts` | Design tokens taken from the mockups. Not wired into any screen yet |
| `apps/mobile/assets/icon/layers/` | Four SVG layers for the iOS layered icon, one folder per layer |
| `apps/mobile/assets/icon/icon-flat.png` | 1024 px flat icon for fallbacks |

Notes on the mockups:

- They will not render by opening them in a browser (they depend on a canvas runtime, `support.js`, that is not in this repo). Read the markup.
- `{{name}}` is a value that changes at runtime. `<sc-for>` is a repeated row. The `<script type="text/x-dc">` block at the bottom shows the state behind them.
- Every flock name, breed, count and dollar figure is sample data. Do not hard-code any of it.
- `docs/redesign/mockups/dark/` holds the same screens in dark mode, using the `dark` palette in `theme.ts`. The hero card, stat strips and active pills keep the teal `#385968` fill in both themes; bottom sheets sit on `#18272E`, one step lighter than the screen.

## Design rules

- **Tokens:** use `palette`, `type`, `radius`, `space` and `size` from `constants/theme.ts`. Replace the hard-coded `colors.*` usage in screens with a `useTheme()` hook that picks `palette.light` or `palette.dark` from `useColorScheme()`. Today the tab bar follows the system theme and every screen is hard-coded light, so dark mode is half broken.
- **Fonts:** Bricolage Grotesque (600, 800) for numbers and headings, Instrument Sans (400, 500, 600) for everything else. Load with `expo-font` through the `@expo-google-fonts` packages; confirm the exact package and export names before relying on the names in `theme.ts`. Remove SpaceMono.
- **Numbers:** always `fontVariant: ['tabular-nums']`.
- **One yellow button per screen.** `palette.action` is reserved for the primary action (Log, Save, Continue). Everything else is a white or teal control.
- **Cards:** white, 1 px `border`, radius 20, no shadow. Only the floating tab bar has a shadow.
- **Icons:** stroke icons at 2 to 2.5 px (Lucide or Ionicons outline). No emoji anywhere; the current screens use emoji as icons and placeholders.
- **Touch targets:** 44 pt minimum. Primary buttons are 52 pt tall.
- **Styling:** stay with `StyleSheet`. NativeWind and `@gorhom/bottom-sheet` are installed but unused; use bottom-sheet for the Add sheet, and remove NativeWind if you do not adopt it.

## Navigation

Replace the four tabs (Flocks, Logs, Expenses, Settings) with three tabs and a floating bar.

```
app/(app)/(tabs)/_layout.tsx    custom floating tab bar
app/(app)/(tabs)/index.tsx      Today
app/(app)/(tabs)/trends.tsx     Trends
app/(app)/(tabs)/history.tsx    History (replaces logs.tsx and expenses.tsx)
app/(app)/flocks/[flockId]/index.tsx    Flock
app/(app)/flocks/[flockId]/summary.tsx  Monthly summary (new)
app/(app)/flocks/[flockId]/edit.tsx     Edit flock (restyle only)
app/(app)/notifications.tsx     Notifications
app/(app)/settings.tsx          Settings (moves out of the tabs)
app/(app)/onboarding/           New, five steps
app/(auth)/sign-in.tsx          Sign in
```

**Floating tab bar** (`mockups/Today.html`, last block): 64 pt tall, radius 32, 16 pt from the screen edges, sitting above the bottom safe-area inset. The active tab is a teal pill with icon and label; inactive tabs show icon and label in `textAccent`. On the right is a 48 pt round add button in `palette.warm` that opens the Add sheet. Give scroll views enough bottom padding to clear the bar.

**Current flock.** Every tab works on one flock at a time. Resolve it as: the user's `defaultFlock` if set, otherwise their only flock, otherwise the first. Keep it in a small context so Today, Trends, History and the Add sheet agree. This fixes a real bug: the Logs tab today logs to `flocks[0]` without saying so. Tapping the flock name in a header opens the Flock screen; with more than one flock it opens a switcher sheet first.

## Screens

### Today (`mockups/Today.html`)

- **Header:** today's date, flock name (tappable), a notifications button with an unread dot, and an avatar button to Settings.
- **Hero card:** the count with minus and plus buttons. Tapping the number opens a number pad so a large count is not many taps. Pre-fill with the 7-day average rounded to a whole number, falling back to yesterday, then 0.
- **Readouts under the count:** Yesterday, 7-day average, Target.
- **Log button:** "Log N eggs". After a successful log the status pill reads "Logged just now" and the button reads "Logged N eggs". If today already has logs, show their total and offer "Add more".
- **Chores:** tasks due today or overdue, plus anything completed today. Tap the circle to complete, with an undo toast for a few seconds. Tapping the row opens the edit modal; drop the hidden long-press.
- **Last 7 days:** seven bars with the number above each. Today's bar is a dashed outline until logged. Show "N% of breed target".
- **Data:** `flocks.getFlock`, `stats.getStats` (range covering the last 7 days), `logs.createLog`, `tasks.markComplete`.

### Add sheet (`mockups/Add.html`, `mockups/AddChore.html`)

One bottom sheet with a segmented control.

- **Expense:** amount, category chips from `expenseCategories` in `packages/shared`, a memo, a date. Uses `expenses.createExpense`.
- **Chore:** title, repeat chips from `recurrenceOptions`, first due date and time, a reminder switch, an optional note. There is no create-task tRPC procedure yet (see Server changes).
- **Note:** the mockup shows a third "Note" segment. There is no notes model. Leave it out of v1 unless Josh asks for it.

### Trends (`mockups/Trends.html`)

- Range control: 7d, 30d, 90d, 1y.
- Total eggs and average a day, a bar chart with a dashed target line, the best day highlighted.
- Three stats: Per dozen, Spent, Lay rate.
- Eggs a day by breed.
- **Data:** `stats.getStats`, `stats.getExpenseStats`, `stats.getBreedStats`.

### History (`mockups/History.html`)

- Eggs and expenses merged in one list, newest first, grouped by week, with All / Eggs / Expenses filters.
- A month strip at the top: eggs, spent, per dozen.
- Swipe a row to edit or delete, with the same confirm alert the Logs tab uses now.
- **Data:** `logs.getLogs` and `expenses.getExpenses`, merged on the client. Both are paginated; fetch pages from each until the visible window is covered.

### Flock (`mockups/Flock.html`)

Photo, a strip (birds, breeds, daily target), the breed list, recurring chores, and a link to the monthly summary. Edit opens the existing edit screen. The breed photo upload is still a TODO in `MOBILE_APP_SPEC.md`; finish it here.

### Monthly summary (`mockups/Summary.html`)

Total eggs, average, best day, days logged, per dozen, spending by category, eggs by breed, and a Share button using the system share sheet. Uses `stats.getFlockSummary`. The web version is in `apps/web/src/app/app/flocks/[flockId]/summary/`.

### Notifications and Settings (`mockups/Notifications.html`, `mockups/Settings.html`)

- **Notifications:** grouped Today / Earlier, unread dot, a View button that follows the notification's `link`, and "Mark all read".
- **Settings:** profile, default flock (`auth.setDefaultFlock`), reminder switches, appearance, privacy policy, version, Sign out, Delete account.

### Sign in and onboarding (`mockups/SignIn.html`, `mockups/Onboarding.html`)

- **Sign in:** Apple first, then Google, then email. Sign-up can share this screen.
- **Onboarding:** mobile has none today. Follow the five steps in `apps/web/src/lib/onboarding.ts` (welcome, first flock, breed groups, optional first egg log, summary). The mockup shows step 3; use the same template for the rest: back button, five-segment progress, title, short explanation, content, one yellow Continue button. A new user with no flock lands here instead of an empty list.

## Web app and iPad: the wide layout

The web app (`apps/web`) gets the same colours, type and structure, laid out for width. The same layout is the target for the Expo app on iPad.

Mockups: `docs/redesign/mockups/wide/`, one file per screen with the same names as the mobile set. They were drawn at 1280 px and are fluid, so they cover an iPad in landscape (1194 or 1366 pt wide) and a desktop browser.

**Shell**

- A left sidebar replaces the floating tab bar: logo, flock switcher, Today / Trends / History / Flock, an Add button, then Notifications and Settings at the bottom. The active item is the same teal pill as the mobile tab bar.
- Content sits in a column capped at 1080 px with 32 px padding.
- Below about 780 px the sidebar and content stack. At phone width the web app should switch to the mobile structure (floating tab bar, single column) rather than a stacked sidebar.

**Screens**

- **Today:** two columns. Left: the hero count card and chores. Right: last 7 days with the number above each bar, three stats (per dozen, spent, lay rate), and eggs by breed. Add chore and Add expense are buttons in the header and open dialogs.
- **Trends:** one full-width 30-day chart, four stats in a row, then By breed and Spending side by side.
- **History:** a four-item month strip and a table (date, entry, breed or category, amount, row actions) instead of swipe rows. The table scrolls sideways inside its card when the window is narrow.
- **Flock** (`wide/Flock.html`): two columns. Left: photo, the birds / breeds / target strip, and the description. Right: breeds as a table (hens, eggs a day, lay rate) and recurring chores with their next due date. Edit flock and the monthly summary are header buttons.
- **Monthly summary** (`wide/Summary.html`): previous and next month buttons and Share in the header. The headline count sits beside a day-by-day chart, then four stats, then By breed and Spending side by side.
- **Notifications** (`wide/Notifications.html`): a single column capped at 760 px, grouped Today and Earlier, with the time on each row.
- **Settings** (`wide/Settings.html`): profile, Sign out and Delete account on the left; Flock, Reminders and App groups on the right.
- **Add expense and Add chore** (`wide/Add.html`, `wide/AddChore.html`): the same form as the mobile sheet, shown as a centred dialog 480 px wide over a dimmed page. On iPad use a form sheet presentation.
- **Sign in** (`wide/SignIn.html`): no sidebar. A teal brand panel on the left and the form, capped at 400 px, on the right. The panels stack on a narrow window.
- **Onboarding** (`wide/Onboarding.html`): no sidebar. One column capped at 920 px with the progress bar on top, the question and running totals on the left, the inputs on the right, and Continue at the bottom right. Use this template for all five steps.
- The sidebar highlights Notifications or Settings when one of them is open. Monthly summary highlights nothing.
- Dark mode was not drawn wide. Apply the `dark` palette the same way as the mobile dark mockups.

**Web implementation notes**

- `apps/web/tailwind.config.cjs` already has `primary`, `secondary`, `accent1` and `accent2`. Extend it with the rest of the tokens in `apps/mobile/constants/theme.ts`, and consider moving the tokens into `packages/shared` so web and mobile read one source.
- Replace Noto Sans in `apps/web/src/app/layout.tsx` with Bricolage Grotesque and Instrument Sans through `next/font/google`.
- Rework `apps/web/src/layouts/AppLayout.tsx` for the new sidebar. Routes become `/app` (Today), `/app/trends`, `/app/history`; keep `/app/flocks/[flockId]` and redirect the old `/app/logs` and `/app/expenses`.
- Keep the existing shadcn components and restyle them (radius, borders, the yellow primary button) rather than replacing them.
- Do the web redesign as its own PRs after mobile step 4, so the two can be reviewed separately.

## Calculations

| Value | Formula |
|---|---|
| Daily target | sum over breeds of `count * averageProduction` (as `ProductionChart` does now) |
| % of breed target | average eggs a day in the range / daily target |
| Lay rate | average eggs a day in the range / total birds |
| Per dozen | expenses in the range / (eggs in the range / 12). Show a dash when there are no eggs |

All date handling must follow the existing rule in `CLAUDE.md`: dates are stored and compared in UTC, and "today" is passed from the client.

## Server changes needed

The mobile app can only call tRPC. These exist as web server actions or not at all:

| Need | Status |
|---|---|
| Create a task | `createNewTask` exists in `apps/web/src/actions/tasks.actions.ts`; add `tasks.createTask` to the tRPC router calling the same service |
| Edit an egg log | Only create and delete exist. Add `logs.updateLog` |
| Mark all notifications read | Add a procedure next to `auth.markNotificationasRead` |
| Delete account | Add a procedure that removes the user's data and the Clerk user |
| Push reminders | Add `expo-notifications`, a device-token column or table, and a sender. This needs a migration; propose it and wait for approval before running it |

Keep to the repository, service, router layering described in `GAP_ANALYSIS.md`.

## Reliability fixes to carry in

- **Lost logs.** `LogEggsModal` closes before the request finishes; a failure leaves only a toast. Keep the entry until the server confirms, and queue it when offline (persisted React Query mutations plus a network listener) so a log made at the coop with no signal is sent later.
- **Wrong flock.** Covered by the current-flock rule above.

## App icon

The layers come from the existing logo (`apps/web/public/chicken.svg`), filled in and split so iOS can light each one separately.

```
apps/mobile/assets/icon/layers/1-head/1-head.svg        cream silhouette
apps/mobile/assets/icon/layers/2-comb/2-comb.svg        terracotta comb
apps/mobile/assets/icon/layers/3-face/3-face.svg        eyes and beak
apps/mobile/assets/icon/layers/4-glasses/4-glasses.svg  dark frames
```

Each SVG is 1024 x 1024 with a transparent background.

The layered icon is committed at `apps/mobile/assets/icon/FlockNerd.icon`. It is an Icon Composer document: a folder holding `icon.json` and an `Assets` folder with the four layers (`head.svg`, `comb.svg`, `face.svg`, `glasses.svg`).

- `icon.json` was written by hand from the format seen in published Icon Composer files, because Apple does not document it. It has not been opened in Icon Composer or built with Xcode yet. Treat the first iOS build as the test.
- It uses only keys seen in real files: an `automatic-gradient` background fill in the brand teal `#385968`, four groups ordered front to back (glasses, face, comb, head), a neutral shadow per group, translucency off, and the shared square and watchOS circle platforms.
- If the build rejects the icon or it renders wrong, do not guess at fixes in `icon.json`. Ask Josh to open `FlockNerd.icon` in Icon Composer on his Mac, or rebuild it there by dragging in the four folders under `layers/`, and save over this one. That is also where the dark and tinted appearances and the glass settings get tuned.

Then you wire it up in `apps/mobile/app.json`:

```json
"ios": { "icon": "./assets/icon/FlockNerd.icon" }
```

Expo supports this from SDK 54. Also point the top-level `icon` and the Android adaptive icon foreground at `assets/icon/icon-flat.png` (or a transparent export of the layers) and set the splash background to `#385968`.

## Before the App Store

- Sign in with Apple is required because Google sign-in is offered.
- In-app account deletion is required because accounts can be created in the app.
- There is no `eas.json`. Add development, preview and production profiles.
- The About row in Settings does nothing today; it is replaced by Privacy policy and Version.

## Suggested order

1. Theme hook, fonts, shared components (card, row, stat strip, segmented control, primary button, floating tab bar).
2. Current-flock context, Today, the Add sheet for expenses.
3. Trends and History; delete the old Logs and Expenses tabs.
4. Flock, Monthly summary, Notifications, Settings.
5. Server additions, then the chore form, log editing, mark all read.
6. Sign in with Apple, onboarding, account deletion.
7. Offline queue, push reminders, icon wiring, EAS setup.

Open a PR at the end of each numbered step so it can be reviewed on a device.

## Out of scope

- The breeding planner and the public marketing site and blog under `apps/web/src/app/(site)`.
- A Home Screen widget and Siri shortcuts. They are good follow-ups once the above ships.

## Check before calling a step done

- `bun run build` still passes for the web app and the mobile app type-checks.
- Each new screen matches its mockup at 390 pt wide and still works at 320 pt and with large text sizes.
- Both light and dark themes are readable: body text at 4.5:1 contrast or better.
- VoiceOver reads every control with a label, and the egg count announces its value when it changes.
