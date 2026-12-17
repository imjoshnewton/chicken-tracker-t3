# FlockNerd public site redesign: handoff

Branch: `redesign/site-pages`. This branch adds design material and new images only. No page code has changed.

The signed-in web app and the mobile app are already in the Homestead design. The public pages under `apps/web/src/app/(site)/` are not: they still use the 2023 layout, a photo hero, old screenshots and a section on installing a PWA. This brings them into line.

## What is on this branch

| Path | What it is |
|---|---|
| `docs/redesign/site/HANDOFF.md` | This file |
| `docs/redesign/site/mockups/*.html` | One file per page. They open in a browser as they are, and reflow down to phone width |
| `apps/web/public/site/app-*.webp` | Seven framed app screens, cut from the current simulator captures |
| `apps/web/public/site/og-image.png` | A new 1200 × 630 social sharing image |
| `apps/web/public/site/flocknerd-hen.svg`, `flocknerd-icon.svg` | The new logo: the hen on its own, and the hen on the teal app-icon tile |

The mockups are static HTML with inline styles. Read the styles for sizes, colours, radii and gaps. Their fonts load from Google Fonts, so they need a network connection to look right.

## Rules that apply to every page

- **Do not change metadata or H1s.** `apps/web/src/lib/seo.ts` and every `<h1>` came out of the keyword work in PR #30. The mockups use the current H1s word for word. Keep them, keep `pageMetadata`, and keep the JSON-LD on the home page.
- **Tokens and fonts.** Use the Homestead tokens the web app already has (the `hs-` Tailwind classes and CSS variables from `apps/web/src/lib/theme/`) and the Bricolage Grotesque and Instrument Sans faces already loaded in `apps/web/src/app/layout.tsx`. Do not add hex values that have a token.
- **Dark mode.** The public pages should follow the same appearance setting as the app. Only light was drawn. Apply the dark palette the way the app screens do; the teal hero, footer and call-to-action bands keep their fill.
- **One yellow button per view.** "Start tracking" is the action button. Everything else is a white, teal or tinted control.
- **Motion.** Drop the `animate__` classes and `MotionDiv`. If anything animates, respect `prefers-reduced-motion`.
- **Images.** Use `next/image` with the alt text from the mockups. The framed screens are transparent WebP at 2× (628 px wide for iPhone, 1132 px for iPad).

## Shell (`(site)/layout.tsx`)

See the top and bottom of any mockup.

- **Header:** the new logo and the wordmark on the left, then About, Blog and Support, then Sign in (white pill) and Start tracking (yellow pill). The current page's link gets the tinted pill. It sits on the page ground, not on a coloured bar, and the content column is 1200 px.
- **Signed in:** replace Sign in and Start tracking with one teal "Open FlockNerd" button to `/app`, and keep `AccountMenu`. This state was not drawn.
- **Phone width:** in the mockup the nav simply wraps onto more lines. Build it properly: below about 640 px keep the logo and Start tracking in the bar and put the links behind a menu button.
- **Logo.** Use the new hen from the app icon (cream head, terracotta comb, dark glasses), not the old white outline chicken. On the light header it is the icon tile (`flocknerd-icon.svg`) at 44 px beside "FlockNerd" in the primary colour. On teal grounds (footer, social image) it is the hen alone (`flocknerd-hen.svg`) beside "Flock" in white and "Nerd" in the action colour. `LogoMark` and `ChickenMark` in `apps/web/src/components/shell/` still draw the old outline; update them so the signed-in sidebar and the public header show the same mark. `FlockNerd-logo-v2.png` and `FlockNerd-logo-square.png` are the old logo and go away with the old header and hero. The favicons and `manifest.json` icons are also the old mark; replace them from `flocknerd-icon.svg`.
- **Footer:** a teal band with the logo, a one-line description, three link groups (FlockNerd, Read, Help) and a bottom line with the year and "Made by one chicken keeper in Pennsylvania". Take the year from the clock; the current footer says 2023. Support and Privacy are not linked from anywhere in the current shell, so this is where they get their links.

## Pages

### Home (`mockups/Home.html`)

Top to bottom:

1. **Hero.** A teal rounded panel: label, the H1 with "backyard flocks" in the action colour, the existing intro paragraph unchanged, Start tracking and Get the iPhone app, and the Today screen on the right over an egg shape and chart bars.
2. **Three feature rows**, alternating sides: Trends, Costs, Your flock. Each has a label, a heading, a sentence, three points and a framed screen in a tinted panel.
3. **Three small cards:** Log in a tap, Chores on Today, Every month, summed up.
4. **Devices panel:** "At the coop and at the desk" with the iPad Trends screen.
5. **From the keeper:** a quote from the About page, with a photo slot.
6. **From the blog:** the three most recent posts.
7. **Call-to-action band.**

Removed from the current page: the photo hero, the "Installing the App" section and its videos (`PWAExample`), the "coming soon" health line, the emoji in headings, and the scroll button (`LearnMoreButton`).

### About (`mockups/About.html`)

The existing text, unchanged, in a reading column, with the photo slot and a three-fact strip (11 chickens, 12 acres, 1 person) beside it. The facts come from the page's own first and fourth paragraphs; if those change, change the strip.

### Blog index (`mockups/Blog.html`)

The newest post as a full-width card, the rest in a wrapping grid. Each card shows date, reading time, title, summary and tags. Cards have a border and no shadow.

### Blog post (`mockups/Post.html`)

A 720 px reading column: back link, tags, title, date and reading time, hero image, the summary as a lead, then the body. The mockup shows the body styles (paragraph, H2, list, quote) with placeholder text. Restyle the MDX `prose` to match and keep `mdxComponents`. Below the article: a sign-up card and three more posts.

### Support (`mockups/Support.html`)

The four questions from `QUESTIONS` as cards on the left. On the right, a teal Contact card with the email as a button and a Privacy card. All wording is the current page's.

### Privacy (`mockups/Privacy.html`)

An "On this page" list built from the policy's nine H2s, and the policy in a 720 px column. The second paragraph ("The short version…") becomes a tinted callout. Do not change any wording or the effective date.

### AI art gallery (`mockups/Gallery.html`)

The same header, a responsive grid of 9:16 tiles with 20 px corners, and the full-size view on the page ground. The tiles in the mockup are placeholders; the real images are in `public/static/images/ai-chicken-art/`.

### `dates`

`(site)/dates/page.tsx` is a leftover date test page that is publicly routable. It is not redesigned. Ask Josh whether to delete it.

## Copy

Unchanged from the current site: every H1, the home intro paragraph, all of About, Support and Privacy, the blog titles and summaries.

New, and a draft for Josh to approve before it ships:

- Home: the hero label, the three feature rows (headings are the App Store captions; the sentences and points are new), the three small cards, the devices panel, the call-to-action band.
- Footer: the one-line description and "Made by one chicken keeper in Pennsylvania".
- Blog and post pages: the sign-up card lines.

Every claim in the new copy was checked against the current app screens or the Support page. None of it mentions a price.

## Images to replace and remove

New files are in `apps/web/public/site/`.

| Old | Used in | Replace with |
|---|---|---|
| `site-header-v2.png` (photo hero) | Home | Nothing. The hero is drawn in CSS with `app-iphone-today.webp` |
| `track-eggs.png`, `track-expenses.png` | Home | `app-iphone-trends.webp`, `app-iphone-history.webp`, `app-iphone-flock.webp` |
| `FlockNerd-Stats-mobile.png` | Home | `app-ipad-trends.webp` |
| `og-image.png` | `seo.ts`, blog posts, gallery | `site/og-image.png`. Either point `OG_IMAGE` at it or copy it over the old file so shared links pick it up |
| `FlockNerd-Installation*`, `FlockNerd-AndroidInstallation*`, `FlockNerd-Demo*` (video) | `PWAExample`, a commented-out block | Nothing. Delete with `PWAExample` |

After the pages are rebuilt, delete the old files that nothing imports, including `site-header.jpg`, `site-header-v3.png` and `FlockNerd-Stats.jpg`. Check `manifest.json` and the app shell before deleting any logo file.

`app-iphone-summary.webp` and `app-ipad-today.webp` are included but not used in the mockups, for the blog cards or later use.

The framed screens were rendered from `apps/mobile/screenshots/raw/` at commit `cefd2fb`. When the app is recaptured, render them again; there is no script for that in the repo yet.

## Things Josh needs to supply or decide

- **App Store link.** "Get the iPhone app" has no destination until the app is live. Until then, hide that button rather than link it nowhere.
- **A photo** of him with the flock, for Home and About. Both show a labelled slot.
- **Blog post images.** The post mockup has a hero image slot; decide whether cards should show images too.
- **Whether to keep the AI art gallery and `dates`.**
- **Approval of the new copy** listed above.

## Suggested order

1. Shell: header, footer, signed-in state, phone menu.
2. Home, with the new images.
3. About, Support, Privacy.
4. Blog index and post.
5. Gallery, then delete the old assets and components.

Open a PR per step.

## Check before calling a step done

- `cd apps/web && bunx tsc --noEmit` and `bun run lint` pass, and `apps/web/src/lib/seo.test.ts` still passes untouched.
- Each page matches its mockup at 1280 px and reads cleanly at 390 px, with no sideways scrolling.
- Every page still has exactly one H1, with its current wording.
- Light and dark are both readable, with body text at 4.5:1 or better.
- Every link and button can be reached by keyboard and shows a focus ring.
