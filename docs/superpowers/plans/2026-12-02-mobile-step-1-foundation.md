# Mobile step 1 — theme, fonts, shared components, floating tab bar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the Expo app the Homestead foundation: shared tokens, a `useTheme()` hook with light/dark/system, the new fonts and stroke icons, a small component kit, and the floating tab bar, without yet replacing any screen.

**Architecture:** Plain-value tokens live in `packages/shared/src/theme.ts` (shared with web later). The mobile app maps them to Expo font names in `apps/mobile/constants/theme.ts` and serves them through a `ThemeProvider` + `useTheme()`. Components in `apps/mobile/components/ui/` read only from `useTheme()`. The existing four tabs keep working, rendered through the new `FloatingTabBar`; screens themselves are replaced in steps 2–4.

**Tech Stack:** Expo SDK 54, Expo Router 6, React 19.1, RN 0.81, TypeScript 5.9, `@expo-google-fonts/bricolage-grotesque`, `@expo-google-fonts/instrument-sans`, `lucide-react-native` + `react-native-svg`, `expo-secure-store`, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-02-homestead-redesign-design.md` (design) and `docs/redesign/HANDOFF.md` (screens, rules). Mockups: `docs/redesign/mockups/Today.html` (tab bar, hero readouts, rows, primary button), `Trends.html` (range control), `Add.html` (chips, segments), dark variants in `docs/redesign/mockups/dark/`.

**Branch:** `redesign/homestead-mobile` (this worktree). Commit as the configured git user. Never stage `logs/`, `.claude/`, or any `logs/` directory created by hooks: always `git add` explicit paths, never `git add -A` / `git commit -a`.

## Global Constraints

- Use `bun` / `bunx` for everything. Native deps go in with `bunx expo install <pkg>` from `apps/mobile`.
- Styling with `StyleSheet` only. NativeWind is removed in this step.
- Cards: surface fill, 1 px `border` colour, radius 20, no shadow. Only the floating tab bar has a shadow.
- One yellow (`action`) button per screen; it is the primary action.
- Touch targets ≥ 44 pt; primary buttons 52 pt tall.
- Numbers always `fontVariant: ['tabular-nums']`.
- Stroke icons only, 2–2.5 px stroke. No emoji anywhere in new code.
- Every interactive control has `accessibilityRole` and `accessibilityLabel`; toggles/segments expose `accessibilityState` (`selected` / `checked`).
- Do not hard-code sample data from mockups.
- Body text contrast ≥ 4.5:1 in both palettes.
- Do not edit anything under `apps/web/` in this step.

## Review Focus

1. **Large text sizes** — with iOS Dynamic Type at its largest accessibility size, tab bar labels and the primary button label must not overflow their pill: tab labels use `maxFontSizeMultiplier={1.3}`; the button label `maxFontSizeMultiplier={1.6}` and `numberOfLines={1}`. Pinned in Task 5/6 by props and checked in Task 7's simulator pass.
2. **Narrow screens and too many tabs** — inactive tabs drop their label (icon only, label kept as `accessibilityLabel`) below 360 pt window width, and whenever there are more than 3 tabs (step 1 still has 4: at 390 pt a 77 pt slot can't hold icon + "Expenses"). Pinned by `tabLayoutFor(width, count)` tests in Task 6.
3. **Stored appearance preference that is missing or garbage** (first launch, a value from an older build) — falls back to `"system"`, never throws. Pinned by `parseAppearance` tests in Task 3.
4. **System scheme `null`/`undefined`** (RN can return it) — resolves to light. Pinned by `resolveScheme` tests in Task 3.
5. **Content hidden behind the floating bar** — every tab screen's scroll content gets bottom padding from `useTabBarInset()`, so the last row is reachable. Checked in Task 7's simulator pass on the Logs tab.

---

### Task 1: Make the mobile app type-check

Baseline: `cd apps/mobile && bunx tsc --noEmit` reports 66 errors. 50 are in `apps/web/src/**` because `@flocknerd/api` re-exports the web router type and the web's path aliases don't resolve from the mobile tsconfig (which also makes every tRPC output `any`). 15 are mutation `.isLoading` (react-query v5 renamed it `isPending` for mutations). 1 is an unused `@ts-expect-error` in `components/ExternalLink.tsx` (that file is deleted in Task 4; delete it here instead if simpler).

**Files:**
- Modify: `apps/mobile/tsconfig.json` (`compilerOptions.paths`)
- Modify: `apps/mobile/app/(app)/flocks/[flockId]/edit.tsx`, `apps/mobile/components/AddFlockModal.tsx`, `BreedFormModal.tsx`, `EditTaskModal.tsx`, `LogEggsModal.tsx`, `LogExpenseModal.tsx` (mutation `isLoading` → `isPending`)
- Modify or delete: `apps/mobile/components/ExternalLink.tsx`

- [ ] **Step 1: Confirm the baseline**
  Run: `cd apps/mobile && bunx tsc --noEmit 2>&1 | grep -c "error TS"` — Expected: `66`.
- [ ] **Step 2: Add the web aliases to the mobile tsconfig `paths`**, keeping the existing `@/*` and `@flocknerd/api` entries: `"@lib/*": ["../web/src/lib/*"]`, `"@components/*": ["../web/src/components/*"]`, `"@utils/*": ["../web/src/utils/*"]`, `"@layouts/*": ["../web/src/layouts/*"]`. (Mobile has no `@lib` etc. of its own; it uses relative imports, so there is no clash.)
- [ ] **Step 3: Re-run `bunx tsc --noEmit`.** Expected: no errors under `../web/`. If web errors remain, fix them only through tsconfig (aliases, `types`), never by editing `apps/web`. Now-real tRPC types may surface new errors in mobile files; fix those in the mobile files.
- [ ] **Step 4: Replace mutation `.isLoading` with `.isPending`** in the files listed (queries keep `isLoading`). Remove the unused `@ts-expect-error`.
- [ ] **Step 5: Verify** — Run: `cd apps/mobile && bunx tsc --noEmit` — Expected: exit 0, no output.
- [ ] **Step 6: Commit** — `git add apps/mobile/tsconfig.json apps/mobile/app apps/mobile/components && git commit -m "fix(mobile): make the app type-check against the real router types"`

### Task 2: Shared design tokens with a contrast guard

**Files:**
- Create: `packages/shared/src/theme.ts`
- Create: `packages/shared/src/contrast.ts`
- Create: `packages/shared/src/theme.test.ts`
- Modify: `packages/shared/src/index.ts` (add `export * from "./theme"; export * from "./contrast";`)
- Modify: `apps/mobile/constants/theme.ts` (becomes the mobile mapping; Task 3)

**Interfaces:**
- Produces (from `@flocknerd/shared`):
  - `palette: { light: Palette; dark: Palette; hero: { bg: string; text: string; muted: string; inset: string } }` — values copied verbatim from the current `apps/mobile/constants/theme.ts`.
  - `type Palette` — keys exactly: `bg, surface, surfaceMuted, border, divider, track, text, textMuted, textAccent, primary, onPrimary, onPrimaryMuted, action, onAction, warm, warmText, sage, success`.
  - `radius = { card: 20, hero: 28, sheet: 28, input: 14, pill: 999 }`, `space = { screenX: 20, gap: 12, cardX: 14 }`, `size = { touch: 44, button: 52, row: 56, tabBar: 64 }` (all `as const`).
  - `type FontRole = "display" | "displaySemi" | "body" | "bodyMedium" | "bodySemi"`.
  - `typeScale: Record<"heroCount"|"bigNumber"|"screenTitle"|"pushedTitle"|"stat"|"section"|"rowTitle"|"body"|"label"|"meta", { role: FontRole; fontSize: number; lineHeight?: number }>` — sizes from the current `type` object (heroCount 80/80, bigNumber 52/52, screenTitle 28, pushedTitle 24, stat 20, section 16, rowTitle 15, body 15, label 13, meta 12) with the role replacing `fontFamily`.
  - `contrastRatio(fg: string, bg: string): number` — WCAG 2.1 relative-luminance ratio for `#RRGGBB`.

- [ ] **Step 1: Write the failing test** `packages/shared/src/theme.test.ts`:
```ts
import { describe, expect, it } from "bun:test";
import { contrastRatio, palette } from "./index";

describe("contrastRatio", () => {
  it("matches WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#FFFFFF", "#385968")).toBeCloseTo(7.51, 1);
  });
});

describe("palette contrast", () => {
  for (const scheme of ["light", "dark"] as const) {
    const p = palette[scheme];
    for (const fg of ["text", "textMuted", "textAccent", "primary", "warmText"] as const)
      for (const bg of ["bg", "surface"] as const)
        it(`${scheme} ${fg} on ${bg} is at least 4.5:1`, () => expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5));
    it(`${scheme} onPrimary on primary`, () => expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5));
    it(`${scheme} onAction on action`, () => expect(contrastRatio(p.onAction, p.action)).toBeGreaterThanOrEqual(4.5));
  }
  it("hero text and muted text on the hero fill", () => {
    expect(contrastRatio(palette.hero.text, palette.hero.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.hero.muted, palette.hero.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
```
- [ ] **Step 2: Run it** — `cd packages/shared && bun test src/theme.test.ts` — Expected: FAIL (`contrastRatio` / `palette` not exported).
- [ ] **Step 3: Create `theme.ts` and `contrast.ts`** per the Interfaces block; export from `index.ts`. (Pre-check: every pair above currently passes, lowest is light `warmText` on `bg` at 5.06.)
- [ ] **Step 4: Run it** — same command — Expected: all PASS.
- [ ] **Step 5: Commit** — `git add packages/shared/src && git commit -m "feat(shared): Homestead design tokens with a contrast check"`

### Task 3: Theme provider, appearance preference, fonts

**Files:**
- Create: `apps/mobile/lib/appearance.ts` (pure)
- Create: `apps/mobile/lib/appearance.test.ts`
- Create: `apps/mobile/providers/ThemeProvider.tsx`
- Modify: `apps/mobile/constants/theme.ts` (replace contents: mobile font mapping only)
- Modify: `apps/mobile/app/_layout.tsx` (load new fonts; wrap in `ThemeProvider`; drop SpaceMono)
- Modify: `apps/mobile/package.json` (`bunx expo install @expo-google-fonts/bricolage-grotesque @expo-google-fonts/instrument-sans`; add `"test": "bun test lib"`)
- Delete: `apps/mobile/assets/fonts/SpaceMono-Regular.ttf`, `apps/mobile/components/useColorScheme.ts`, `apps/mobile/components/useColorScheme.web.ts` (after confirming no imports remain)

**Interfaces:**
- Consumes: `palette`, `radius`, `space`, `size`, `typeScale`, `FontRole` from `@flocknerd/shared` (Task 2).
- Produces:
  - `type Appearance = "system" | "light" | "dark"`; `type Scheme = "light" | "dark"` in `lib/appearance.ts`.
  - `parseAppearance(raw: string | null | undefined): Appearance` — unknown/missing → `"system"`.
  - `resolveScheme(pref: Appearance, system: "light" | "dark" | null | undefined): Scheme` — `system` pref follows the OS, OS `null`/`undefined` → `"light"`.
  - `APPEARANCE_KEY = "appearance"` (secure-store key).
  - `fontFamily: Record<FontRole, string>` and `fontAssets` (the object passed to `useFonts`) in `constants/theme.ts`. Confirm export names in the installed packages' `index.d.ts`; expected `BricolageGrotesque_600SemiBold`, `BricolageGrotesque_800ExtraBold`, `InstrumentSans_400Regular`, `InstrumentSans_500Medium`, `InstrumentSans_600SemiBold`.
  - `type Theme = { scheme: Scheme; colors: Palette; hero: typeof palette.hero; type: Record<keyof typeof typeScale, TextStyle>; radius; space; size }` where each `type` entry is `{ fontFamily: fontFamily[role], fontSize, lineHeight? }`.
  - `ThemeProvider({ children })` and `useTheme(): Theme` and `useAppearance(): { appearance: Appearance; setAppearance(a: Appearance): Promise<void> }` from `providers/ThemeProvider.tsx`. The provider reads `APPEARANCE_KEY` with `expo-secure-store` on mount, renders with `"system"` until read, and persists on `setAppearance`.

- [ ] **Step 1: Write the failing test** `apps/mobile/lib/appearance.test.ts`:
```ts
import { describe, expect, it } from "bun:test";
import { parseAppearance, resolveScheme } from "./appearance";

describe("parseAppearance", () => {
  it("keeps valid values", () => {
    for (const v of ["system", "light", "dark"] as const) expect(parseAppearance(v)).toBe(v);
  });
  it("falls back to system for missing or unknown values", () => {
    for (const v of [null, undefined, "", "Dark", "auto", "{}"]) expect(parseAppearance(v)).toBe("system");
  });
});

describe("resolveScheme", () => {
  it("follows the OS for system", () => {
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", "light")).toBe("light");
  });
  it("treats an unknown OS scheme as light", () => {
    expect(resolveScheme("system", null)).toBe("light");
    expect(resolveScheme("system", undefined)).toBe("light");
  });
  it("an explicit choice wins over the OS", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });
});
```
- [ ] **Step 2: Run it** — `cd apps/mobile && bun test lib/appearance.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement `lib/appearance.ts`** per Interfaces.
- [ ] **Step 4: Run it** — Expected: PASS.
- [ ] **Step 5: Install fonts, rewrite `constants/theme.ts`, add `ThemeProvider`.** In `app/_layout.tsx`, `useFonts(fontAssets)` replaces the SpaceMono/FontAwesome font map (keep `...FontAwesome.font` only while `FontAwesome` is still imported anywhere; Task 6 removes the last use), and `<ThemeProvider>` wraps everything inside `GestureHandlerRootView`. Set the root `StatusBar` style from `useTheme().scheme`.
- [ ] **Step 6: Verify** — `bunx tsc --noEmit` exit 0; `bun test lib` all pass; `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear` completes without a resolution error (proves the font packages bundle).
- [ ] **Step 7: Commit** — `git add apps/mobile/lib apps/mobile/providers/ThemeProvider.tsx apps/mobile/constants/theme.ts apps/mobile/app/_layout.tsx apps/mobile/package.json bun.lockb apps/mobile/assets/fonts apps/mobile/components/useColorScheme.ts apps/mobile/components/useColorScheme.web.ts && git commit -m "feat(mobile): theme provider with appearance preference and Homestead fonts"` (use `git rm` for deletions).

### Task 4: Icons, and remove NativeWind and template leftovers

**Files:**
- Modify: `apps/mobile/package.json`, `bun.lockb` (`bunx expo install react-native-svg lucide-react-native`; `bun remove nativewind tailwindcss` in `apps/mobile`)
- Create: `apps/mobile/components/ui/Icon.tsx`
- Delete (each only after `grep -rn` shows no remaining import outside the deleted set): `apps/mobile/app/_deprecated_tabs/`, `apps/mobile/app/modal.tsx`, `apps/mobile/components/EditScreenInfo.tsx`, `StyledText.tsx`, `__tests__/StyledText-test.js`, `ExternalLink.tsx`, `Themed.tsx`, `useClientOnlyValue.ts`, `useClientOnlyValue.web.ts`. If `app/+not-found.tsx` imports any of these, rewrite it with plain RN + `useTheme()` instead.

**Interfaces:**
- Produces: `Icon({ name, size = 20, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number })` where `IconName` is a string union mapped to lucide components: `today` (Sun), `trends` (BarChart3 or the closest three-bar icon), `history` (List), `plus` (Plus), `minus` (Minus), `bell` (Bell), `chevronDown` (ChevronDown), `chevronRight` (ChevronRight), `check` (Check), `flock` (Home), `settings` (Settings), `receipt` (Receipt), `close` (X). All decorative icons render with `accessible={false}`.

- [ ] **Step 1: Install / remove packages** as listed. If `lucide-react-native` fails to install or bundle on SDK 54, use `Ionicons` outline glyphs from `@expo/vector-icons` behind the same `Icon` API and say so in the commit message.
- [ ] **Step 2: Create `Icon.tsx`.**
- [ ] **Step 3: Delete the leftovers** listed above.
- [ ] **Step 4: Verify** — `bunx tsc --noEmit` exit 0; `grep -rn "nativewind\|SpaceMono\|EditScreenInfo\|StyledText\|Themed" apps/mobile --include="*.ts" --include="*.tsx" --include="*.js" --include="*.json" | grep -v node_modules` prints nothing; `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear` succeeds.
- [ ] **Step 5: Commit** — explicit `git add`/`git rm` paths; message `chore(mobile): stroke icons; remove NativeWind and template leftovers`.

### Task 5: Component kit

All components live in `apps/mobile/components/ui/`, take colours only from `useTheme()`, and export from `components/ui/index.ts`. Styles are copied from the mockups' inline styles (Today.html hero readouts, chore rows and Log button; Trends.html range control; Add.html chips).

**Files:**
- Create: `apps/mobile/components/ui/{Card,Row,StatStrip,SegmentedControl,Chip,PrimaryButton,IconButton,index}.tsx` (index is `.ts`)
- Create: `apps/mobile/app/dev/ui.tsx` (component gallery, `__DEV__` only)
- Modify: `apps/mobile/app/_layout.tsx` (`AuthGate` skips its redirect when `__DEV__ && segments[0] === "dev"`)

**Interfaces (Produces):**
- `Card({ children, style?, padded = true })` — `surface` fill, 1 px `border`, `radius.card`, padding `space.cardX` when `padded`, no shadow.
- `Row({ title, meta?, metaTone?: "accent" | "warm" | "muted", leading?: ReactNode, trailing?: ReactNode, onPress?, divider = true, done = false, accessibilityLabel? })` — min height 46 (mockup chore row), `type.rowTitle` at weight 500 per mockup, `divider` draws a 1 px `divider` bottom border, `done` = muted colour + line-through. Whole row is the press target when `onPress` is set.
- `StatStrip({ items: { label: string; value: string; tone?: "default" | "action" }[]; variant: "hero" | "surface" })` — equal columns, 1 px separators between columns (`rgba(255,255,255,0.2)` on hero, `divider` on surface), label `type.meta`, value `type.stat` tabular. `variant="hero"` uses the hero muted/text colours on `rgba(255,255,255,0.1)`, radius 16; `tone="action"` colours the value with `action`. The strip is one accessibility element whose label reads "Label value, Label value, …".
- `SegmentedControl<T extends string>({ options: { value: T; label: string }[]; value: T; onChange(v: T): void; size?: "compact" | "full"; accessibilityLabel: string })` — `compact` = Trends range control (track: surface + border, radius 22, padding 3; segment 44×38, radius 19; selected = `primary` fill + `onPrimary` text); `full` = Add sheet segments (segments stretch, height 44, radius 22). Each segment `accessibilityRole="tab"`, `accessibilityState={{ selected }}`; container `accessibilityRole="tablist"`.
- `Chip({ label, selected, onPress })` — height 44, padding 16, radius 22, 1 px border; selected = `primary` fill / `onPrimary` text, else `surface` / `border` / `text`; `accessibilityRole="button"`, `accessibilityState={{ selected }}`.
- `PrimaryButton({ label, onPress, tone = "action", disabled?, loading? })` — height 52, radius 26, `type.label` size 16 weight 600; `tone="action"` = yellow (the one-per-screen button), `tone="primary"` = teal with `onPrimary`; `loading` shows an `ActivityIndicator` and sets `accessibilityState={{ busy: true }}`; label `numberOfLines={1}`, `maxFontSizeMultiplier={1.6}`.
- `IconButton({ icon: IconName, onPress, accessibilityLabel, variant = "surface" | "primary" | "warm" | "heroInset", size = 44, badge = false })` — round; `badge` draws the 9 pt `warm` unread dot with a 2 pt surface ring at top 9 / right 10 (Today.html bell).

- [ ] **Step 1: Implement the components** per Interfaces.
- [ ] **Step 2: Build `app/dev/ui.tsx`**: a ScrollView showing every component and variant, in both a light and dark section is not needed (it follows the theme); include a row of three appearance chips (System / Light / Dark) wired to `useAppearance()` so the gallery can be screenshotted in each theme.
- [ ] **Step 3: Verify** — `bunx tsc --noEmit` exit 0; `grep -rn "#[0-9A-Fa-f]\{6\}" apps/mobile/components/ui` prints nothing except `rgba(...)` hero overlay literals documented in the mockup (no hex colours outside the tokens).
- [ ] **Step 4: Commit** — `git add apps/mobile/components/ui apps/mobile/app/dev apps/mobile/app/_layout.tsx && git commit -m "feat(mobile): Homestead component kit and dev gallery"`

### Task 6: Floating tab bar

**Files:**
- Create: `apps/mobile/lib/tabLayout.ts` (pure) and `apps/mobile/lib/tabLayout.test.ts`
- Create: `apps/mobile/components/ui/FloatingTabBar.tsx`
- Create: `apps/mobile/components/ui/useTabBarInset.ts`
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx` (use `tabBar={(props) => <FloatingTabBar {...props} />}`; themed headers; remove `FontAwesome`)
- Modify: `apps/mobile/app/(app)/(tabs)/{index,logs,expenses,settings}.tsx` (scroll content `paddingBottom: useTabBarInset()`; replace any `FontAwesome` icon with `Icon`)
- Modify: `apps/mobile/app/_layout.tsx` (drop `...FontAwesome.font` once no file imports FontAwesome)

**Interfaces:**
- Consumes: `Icon`, `IconButton`, `useTheme`.
- Produces:
  - `tabLayoutFor(windowWidth: number, tabCount: number): { showInactiveLabels: boolean }` — `true` only when `windowWidth >= 360 && tabCount <= 3`.
  - `FloatingTabBar(props: BottomTabBarProps & { onAdd?: () => void })` — absolute, left/right 16, bottom = safe-area bottom inset + 8 (mockup draws 22 from the frame edge on a device with an inset), height `size.tabBar` (64), radius 32, `surface` fill, 1 px `border`, shadow `0 10 28 rgba(36,53,61,0.16)` (iOS `shadow*`, Android `elevation: 8`). Active tab: pill height 48, padding 16, radius 24, `primary` fill (in dark, `palette.hero.bg` so the pill stays teal per the handoff), icon + label in `onPrimary` / white, weight 600 size 14. Inactive: `flex: 1`, icon + label in `textAccent`, weight 500. Icons from each route's `options.tabBarIcon` name via a `tabIcon` option: routes set `options={{ title, tabBarAccessibilityLabel }}` and the bar maps route name → `IconName` with a local map (`index` → `flock`, `logs` → `history`, `expenses` → `receipt`, `settings` → `settings` for step 1). A route whose `options.tabBarBadge` is set shows the warm dot on its icon. When `onAdd` is passed, a 48 pt round `warm` `IconButton` with `plus` sits at the right with label "Add expense or chore"; step 1 passes no `onAdd`, so it is hidden. Each tab `accessibilityRole="tab"`, `accessibilityState={{ selected }}`, label = route title (+ ", N unread" when badged).
  - `useTabBarInset(): number` = `size.tabBar + safeAreaBottom + 8 + 16`.

- [ ] **Step 1: Write the failing test** `apps/mobile/lib/tabLayout.test.ts`:
```ts
import { describe, expect, it } from "bun:test";
import { tabLayoutFor } from "./tabLayout";

describe("tabLayoutFor", () => {
  it("hides inactive labels on narrow phones", () => {
    expect(tabLayoutFor(320, 3).showInactiveLabels).toBe(false);
    expect(tabLayoutFor(359, 3).showInactiveLabels).toBe(false);
  });
  it("hides inactive labels with more than three tabs at any width", () => {
    expect(tabLayoutFor(390, 4).showInactiveLabels).toBe(false);
    expect(tabLayoutFor(1024, 4).showInactiveLabels).toBe(false);
  });
  it("shows them from 360 pt with three tabs", () => {
    expect(tabLayoutFor(360, 3).showInactiveLabels).toBe(true);
    expect(tabLayoutFor(390, 3).showInactiveLabels).toBe(true);
  });
});
```
- [ ] **Step 2: Run it** — `cd apps/mobile && bun test lib/tabLayout.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `tabLayout.ts`**, then run — Expected: PASS.
- [ ] **Step 4: Implement `FloatingTabBar`, `useTabBarInset`, and wire the tabs layout and screens** as listed. Tab labels use `maxFontSizeMultiplier={1.3}`.
- [ ] **Step 5: Verify** — `bunx tsc --noEmit` exit 0; `bun test lib` all pass; `grep -rn "FontAwesome" apps/mobile/app apps/mobile/components` prints nothing; `bunx expo export --platform ios --output-dir "$TMPDIR/fn-export" --clear` succeeds.
- [ ] **Step 6: Commit** — explicit paths; message `feat(mobile): floating tab bar`.

### Task 7: Simulator check against the mockups

No code unless the check finds a defect (fix it in the owning component, re-run its task's verification, commit `fix(mobile): …`).

- [ ] **Step 1: Build and launch** on the `iPhone 17e` simulator (closest to the 390 pt mockups; use `iPhone 17` if 17e is unavailable): from `apps/mobile`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_Y2xlcmsuZmxvY2tuZXJkLmNvbSQ EXPO_PUBLIC_API_URL=https://flocknerd.com bunx expo run:ios --device "iPhone 17e"`. Expected: app launches to the sign-in screen with no red box.
- [ ] **Step 2: Gallery screenshots** — `xcrun simctl openurl booted "flocknerd://dev/ui"`; capture light and dark (`xcrun simctl ui booted appearance light|dark`, plus the gallery's Light/Dark chips) with `xcrun simctl io booted screenshot <scratchpad>/step1-gallery-{light,dark}.png`. Compare each component against its mockup source (sizes, radii, colours, fonts). Expected: Bricolage on numbers/headings, Instrument Sans elsewhere, no emoji, no hex outside tokens.
- [ ] **Step 3: Large text** — `xcrun simctl ui booted content_size accessibility-extra-extra-extra-large`, re-screenshot the gallery: tab labels and the primary button label stay inside their pills. Reset with `content_size large`.
- [ ] **Step 4: Tab bar on a real screen** — if a FlockNerd dev/test account is available, sign in and screenshot the Logs tab scrolled to the bottom: the last row sits above the floating bar. If no account is available, say so in the PR body instead of skipping silently.
- [ ] **Step 5: Record results** in the PR body (screenshots attached or summarised).

### Task 8: Open the step-1 PR

- [ ] **Step 1:** `git push -u origin redesign/homestead-mobile`.
- [ ] **Step 2:** `gh pr create --base main --head redesign/homestead-mobile --title "Homestead redesign, step 1: theme, fonts, components, floating tab bar"` with a body that lists: what changed; that screens are unchanged until steps 2–4 (existing screens still use `constants/Colors.ts`); the Claude Design defaults and Claude's calls from the design doc this step relies on (tokens in `packages/shared`, Lucide icons, appearance stored on device, inactive tab labels hidden below 360 pt and while there are 4 tabs); the verification commands run and their results; Task 7's simulator findings; what Josh should check on a device.
