Last verified: 2026-12-07 against `53c5975de2c8848eab9f30d3f15680372891369e` (`main`).

## Current goal

FlockNerd is a chicken, duck, and quail egg tracker: a Next.js web app and an Expo iPhone/iPad app on one Bun workspace. The Homestead redesign (Today first, then Trends and History, shared tokens, dark mode) is on `main` through mobile steps 1–6, the four web phases, and the iPad sidebar. What is left of that redesign is step 7: an egg log made with no signal has to survive until the server confirms it, and chore reminders have to be able to reach the phone. iOS release builds already go through the local Xcode script. Public-page listing copy is in review on [PR #30](https://github.com/imjoshnewton/chicken-tracker-t3/pull/30); leave that branch alone.

## Status of recent plans

Checked against the code on the commit above. The checkboxes inside the plan files were the writing plan. They were not ticked when the code merged. There are no open GitHub issues.

| Plan | Status | What the code shows |
|---|---|---|
| [Handoff](redesign/HANDOFF.md) (2026-12-01/02) | Partly done | Design spec for mockups, tokens, and screen rules. The opening claim that the branch only adds design material is out of date. Steps 1–6 below are on `main`. Step 7 is not. |
| [Design spec](superpowers/specs/2026-12-02-homestead-redesign-design.md) | Partly done | Same split. Screen rules still apply. Steps 1–6, the web PRs, and iPad wide layouts landed. Step 7 did not, except the icon. |
| [Mobile step 1](superpowers/plans/2026-12-02-mobile-step-1-foundation.md) | Done | `ThemeProvider`, Bricolage Grotesque and Instrument Sans, shared UI kit, floating tab bar. Merged as PR #13. NativeWind is not a mobile dependency. |
| [Mobile step 2](superpowers/plans/2026-12-02-mobile-step-2-today.md) | Done | Current-flock context, Today (`apps/mobile/app/(app)/(tabs)/index.tsx`), Add expense. A failed log toasts "Couldn't log eggs. Try again." and stays on screen. Nothing is queued for later. Merged as PR #14. |
| [Mobile step 3](superpowers/plans/2026-12-03-mobile-step-3-trends-history.md) | Done | Trends and History are the tabs. `logs` and `expenses` are registered with `href: null`. Merged as PR #15. |
| [Mobile step 4](superpowers/plans/2026-12-03-mobile-step-4-flock-settings.md) | Done | Flock, monthly summary, notifications, settings (settings is off the tab bar). Merged as PR #17. |
| [Mobile step 5](superpowers/plans/2026-12-03-mobile-5.md) | Done | `tasks.createTask`, `logs.updateLog`, mark-all-read, `breeds.confirmPhotoUpload`. The chore form matches the web form. The mockup's "Remind me" switch was left out until push reminders. Merged as PR #23. |
| [Mobile step 6](superpowers/plans/2026-12-03-mobile-6.md) | Done in code | Sign in with Apple, five-step onboarding, in-app account deletion, eggs-per-year on mobile. `PRIVACY_POLICY_URL` in `packages/shared/src/screens/settings.ts` is `null`, so the privacy row stays hidden. Merged as PR #26. The plan's "Still to run (Josh)" list is production setup, not unfinished app code. |
| [Web 1 shell](superpowers/plans/2026-12-03-web-1-shell.md) | Done | Sidebar in `apps/web/src/components/shell/Sidebar.tsx`, Homestead tokens, `/app` as Today. GET `/app/logs` and `/app/expenses` redirect to `/app/history` from `apps/web/src/middleware.ts`. Merged as PR #18. |
| [Web 2 screens](superpowers/plans/2026-12-03-web-2-screens.md) | Done | Today, Trends, History, and the Add dialogs under `apps/web/src/components/homestead/`. Merged as PR #19. |
| [Web 3 rest](superpowers/plans/2026-12-03-web-3-rest.md) | Done | Flock, monthly summary, notifications, settings. Merged as PR #20. |
| [Web 4 auth](superpowers/plans/2026-12-03-web-4-auth.md) | Done | Sign in, sign up, and onboarding. Sign in with Apple and Google on the web, and Terms / Privacy pages, were left out of this plan on purpose. Merged as PR #21. |
| [iPad wide](superpowers/plans/2026-12-03-ipad-wide.md) | Done in code | `useIsWide()` (780 pt) shows `Sidebar` and hides the floating tab bar (`apps/mobile/app/(app)/_layout.tsx`). Merged as PR #22. The plan's simulator pass is a device check and is not recorded in the repo. |

Step 7 of the handoff (offline queue, push reminders, icon wiring, EAS) has no plan file of its own. Split:

- **Icon wiring: done.** `apps/mobile/app.json` points `ios.icon` at `assets/icon/FlockNerd.icon`, the top-level `icon` at `assets/icon/icon-flat.png`, and the splash background at `#385968`. Landed with PR #25.
- **Android adaptive foreground: not updated.** It still points at `apps/mobile/assets/images/adaptive-icon.png`. The handoff asked for `icon-flat.png`. Shipping notes in `apps/mobile/README.md` are iOS-only.
- **EAS: not started, and not the shipping path.** There is no `eas.json`. Release builds use `apps/mobile/scripts/build-ios.sh` (`bun run mobile:build:ios`), documented in `apps/mobile/README.md`. Merged as PR #12.
- **Offline queue: not started.** No persisted mutation queue and no network listener that retries a log.
- **Push reminders: not started.** `expo-notifications` is not a dependency. The Task table has no device-token column. The chore form has no reminder switch.

**3D eggs on Today: on `main` (PR #48), waiting for a check on a real iPhone.** The hero on web and mobile shows eggs in a carton or a basket, always the same number as the hero's big count (`status.heroCount`). Keep the scene's height the same in both apps. The scene is `packages/egg-scene` (three.js, no React, model included). Web loads it after the page in `apps/web/src/components/homestead/today/EggScene.tsx`; mobile runs it in a web view through an Expo DOM component, `apps/mobile/components/today/EggSceneDom.tsx`. It adds the `react-native-webview` native module, so mobile needs a new native build.

[PR #30](https://github.com/imjoshnewton/chicken-tracker-t3/pull/30) (open, branch `aso/keyword-first-page-titles`) is keyword-first titles on the public pages. It is not on `main`. Do not push to that branch.

Older docs, outside this window, that will send you the wrong way:

- [MOBILE_APP_SPEC.md](../MOBILE_APP_SPEC.md) — superseded. February 2026 port (four tabs, NativeWind, EAS, victory-native). The checkboxes are not the current app.
- [GAP_ANALYSIS.md](../GAP_ANALYSIS.md) — superseded. The repository layer it asked for is `apps/web/src/data/`.
- [WORKSTREAM_GUIDE.md](../WORKSTREAM_GUIDE.md) — superseded. The `workstream-1`, `workstream-2`, and `workstream-3` directories are not in the repo.
- [db-optimization-checklist.md](../db-optimization-checklist.md) — May 2025 Neon checklist. Some boxes are still open (compound indexes beyond the notification index in migration `0004`, schema field sizes, extra caching). Not re-audited here. Do not start it ahead of Next up.
- [LINKING_CLERK_ACCOUNTS.md](../LINKING_CLERK_ACCOUNTS.md) — still a how-to for the link-accounts route, not a feature plan.

## Next up

1. **Offline queue for egg logs.** A log at the coop with no signal is only a toast today; the handoff's reliability note and step 7 both ask for it to be sent later.
   - Acceptance: a `logs.createLog` that fails, or that starts while offline, stays on the device and is sent once when the network returns; the same log is not created twice; Today does not show "Logged" until the server has confirmed; a `bun test` covers it under `TZ=America/Los_Angeles` and `TZ=Pacific/Auckland`.
   - [Handoff, reliability and suggested order item 7](redesign/HANDOFF.md). [Design spec](superpowers/specs/2026-12-02-homestead-redesign-design.md).

2. **Push reminders for chores.** Step 5 left the "Remind me" switch out until this exists. The design spec says to stop before running the migration.
   - Acceptance: propose the device-token migration and wait for Josh before running it against any shared database. After approval, add `expo-notifications`, store a token per device, send when a chore is due, and show the reminder switch on the mobile and web chore forms. A chore saved with the switch off never notifies.
   - [Handoff, server changes](redesign/HANDOFF.md). [Mobile step 5](superpowers/plans/2026-12-03-mobile-5.md) (the deferred switch).

3. **Deletion-aware photo uploads on the web.** Mobile confirms breed photos with `breeds.confirmPhotoUpload`. The web flock photo field still uploads through `apps/web/src/lib/firebase-upload.ts`, which writes to Storage directly, outside the account-deletion sweep.
   - Acceptance: web flock and breed photo uploads use the same deletion-aware signed URL path as mobile. A photo that starts after deletion has been requested cannot remain as an object the sweep misses. New code does not add a direct client write. If Storage rules themselves have to change, that part is Josh's (see open questions).
   - [Mobile step 6, Still to run](superpowers/plans/2026-12-03-mobile-6.md).

4. **Privacy policy URL (proposed).** Settings and sign-in render the privacy line only when `PRIVACY_POLICY_URL` is set. It is `null`. Web 4 left Terms and Privacy pages out of scope, and step 6 lists a URL plus the App Store Connect privacy fields as still to run.
   - Acceptance: after Josh names the URL, set `PRIVACY_POLICY_URL`, show the row in Settings and on sign-in, and add a page in this repo only if he wants the policy hosted here.
   - [Mobile step 6, Still to run](superpowers/plans/2026-12-03-mobile-6.md). [Web 4](superpowers/plans/2026-12-03-web-4-auth.md).

5. **Android adaptive icon (proposed).** The handoff's icon section says the Android adaptive foreground should be `assets/icon/icon-flat.png`. `app.json` still points it at `assets/images/adaptive-icon.png`. Do this only if Android is in scope (see open questions). iOS already uses `FlockNerd.icon`.
   - Acceptance: `expo.android.adaptiveIcon.foregroundImage` is `./assets/icon/icon-flat.png`, and the adaptive background stays `#385968`.
   - [Handoff, app icon](redesign/HANDOFF.md).

6. **Public site redesign.** Josh asked for the public pages to match the Homestead design and for the old screenshots to be replaced. The mockups, new images and page-by-page rules are on `redesign/site-pages`.
   - Acceptance: the shell, Home, About, Blog, a blog post, Support, Privacy and the AI gallery match `docs/redesign/site/mockups/`; every H1 and all of `apps/web/src/lib/seo.ts` are unchanged; the old screenshots, the PWA install section and its videos are gone; new copy on Home is approved by Josh before it ships.
   - [Site handoff](redesign/site/HANDOFF.md).

## Open questions for Josh

Decisions only. Agents should not guess these.

1. **Push-reminder migration.** Approve a device-token table (and running that migration) before anyone starts item 2 above? The design spec says to stop there.
2. **Privacy policy.** What is the URL for `PRIVACY_POLICY_URL`? Should Terms and Privacy pages live in this repo? Web 4 left them out on purpose.
3. **Production checklist from mobile step 6.** Which of these are already done: migration `0003_user_deletion_requested` on production, the QStash schedule posting to `https://flocknerd.com/api/account-deletions`, Clerk's native Apple provider, the Apple revocation key env vars, the Firebase Storage lifecycle rule, and the read-only orphan audit? This repo cannot see production. The SQL is in the plan; do not run a delete from it.
4. **Old ledgers.** The Todoist project under Freelance and the Obsidian vault README (below) still describe earlier ideas, including timelines and a Todoist integration. Which of those, if any, are still in scope?
5. **Explicitly out of scope so far:** Android as a shipping target, a Home Screen widget, Siri shortcuts, the Add-sheet Note segment (no notes model), and the breeding planner. Should any of those move into scope? The marketing site moved into scope on 2026-12-16 (Next up, item 6).
6. **[PR #30](https://github.com/imjoshnewton/chicken-tracker-t3/pull/30)** is the public-page listing change, open for review. Agents must not push to `aso/keyword-first-page-titles`.

## Where else things live

Do not copy these into this file.

- Todoist project **FlockNerd** under Freelance, eight tasks added in 2023: <https://app.todoist.com/app/project/6hcVV7w72GrH37vc>
- A second Todoist project also named **FlockNerd**, under Projects, with no tasks: <https://app.todoist.com/app/project/6PjV6CMHX5wchVQR>
- Obsidian vault README that calls FlockNerd a keep-alive lane. It is not in this repo. Dropbox (Josh Newton and the Newton Institute team folder), Google Drive, and Slack did not turn up the file from this environment. Read that README from the vault before promoting an old idea into Next up.
- iOS build and TestFlight steps: [apps/mobile/README.md](../apps/mobile/README.md)
- Open listing PR (do not edit): <https://github.com/imjoshnewton/chicken-tracker-t3/pull/30>

## How to update this file

Before you finish a work session, update the `Last verified` line with the date and the commit you actually checked. Move finished items out of Next up and say where they landed. Add new items the same way: one-line why, acceptance criteria, and a link to the spec or plan. Mark anything you inferred, with no spec behind it, as `(proposed)`. Leave Josh's decisions in Open questions until he answers them.
