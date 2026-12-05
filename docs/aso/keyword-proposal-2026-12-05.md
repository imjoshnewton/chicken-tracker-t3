# Keyword proposal, December 5, 2026

The goal is keyword-first titles for flocknerd.com. This doc also proposes metadata for the future App Store listing.

## Sources and limits

There's no Astro access, so the evidence comes from these proxies, all fetched on December 5, 2026:

- **Google autocomplete:** `suggestqueries.google.com/complete/search?client=firefox&q=<prefix>`
- **App Store search hints, US storefront 143441:** `search.itunes.apple.com/WebObjects/MZSearchHints.woa/wa/hints?clientApplication=Software&term=<prefix>`
  - The UK (143444), Canada (143455) and Australia (143460) storefronts were also checked for "chicken egg".
- **Competitors:** `itunes.apple.com/search?country=us&entity=software&limit=10`
  - The top results and their rating counts are listed.
  - "Strong" means 1,000 or more ratings.
- **Apple Search Ads popularity:** not used.
  - The App Store Connect API key here doesn't cover Search Ads, which uses a separate OAuth client.
  - No popularity or difficulty scores were available.
  - "Hint rank" below is the position in the autocomplete list, which is the closest proxy.

## Keyword evidence

| Term | Google autocomplete | App Store hint (US) | Top App Store results (ratings) | Strong competitors in top 10 | Verdict |
|---|---|---|---|---|---|
| chicken egg tracker | Exact term is suggestion 1; "chicken egg tracker app" and "chicken egg laying tracker" follow | Under "chicken e": 4 of 10 hints are egg trackers. Under "chicken egg": "chicken & egg tracker" is hint 2 | Chicken & Egg Tracker (33), FlockFriend (2), Flockstar: Poultry Tracker (143), Daily Eggs (5) | 0 | **Primary keyword.** Real demand and weak competitors. |
| egg tracker | Suggestion 1. Other suggestions are games and spreadsheets | "egg tracker": 9 of 10 hints are flock egg apps (the other is a fertility app) | Daily Eggs (5), Chicken & Egg Tracker (33), FlockPlenty (48) | 0 | **Use.** Covered by the title. |
| chicken tracker | "chicken tracker app" is suggestion 3; GPS and game noise | "chicken tracker" is hint 5 under "chicken t" | Chicken & Egg Tracker (33), Flockstar (143), Feathrs (8) | 0 | **Use.** Covered by title words. |
| backyard chicken | "backyard chicken app" is suggestion 1 | "my coop: backyard chickens" is hint 2 under "backyard" and "coop" | Backyard Chickens (BYC) (61), RoostScan (467) | 1 (a game) | **Use**, in the subtitle. |
| flock | "flock tracker" is mostly Flock Safety license-plate cameras | "flockmanager: chicken keeper" and "flockstar" are hints | Flock Safety (7,917) leads | 1 | **Use with "manager"**, not alone. "Flock" by itself means surveillance cameras in search. |
| flock manager | n/a | "poultry flock manager" is a hint under "poultry"; so is "flockmanager: chicken keeper" | Easy Poultry & Chicken Manager (5), Kukufarm (2) | 0 | **Use**, in the web title and keyword field. |
| coop / coop chores | "chicken coop chores" is suggestion 1 | "coop" hint 2 is a chicken app | Coop: Tech for Happy Chickens (38); grocery co-ops are noise | 1 (a game) | **Use** "coop chores" in the subtitle. It's a real feature and few rivals use it. |
| poultry | "poultry tracker" is suggestion 1 | "poultry flock manager", "farmigo: poultry manager" | Flockstar (143), PoultryPal (10) | 0 | **Keyword field.** |
| egg production | "egg production tracker" and "egg laying tracker app" | n/a | n/a | n/a | **Keyword field** ("production", "laying"). |
| hen | "hen tracker" is suggestion 1, plus noise ("hen do") | No flock hints under "hen" | SHEIN, Hay Day, dating apps | 8 | **Keyword field only.** Too noisy for the title. |
| duck | No duck egg suggestions | "duck egg" hints are games only | DuckDuckGo (2.4M) | 5 | **Keyword field only.** |
| quail | No quail egg suggestions | No flock hints | Quail Breeder (1) | 0 | **Keyword field.** Cheap to cover. |
| homestead | "homestead app" is suggestion 5, behind tax-exemption searches | "homestead field guide", farm games | Big Farm Homestead (3,511) | 2 | **Keyword field only.** |
| chicken expense tracker | No suggestions | No hints | Restaurant apps | 10 | **Skip as a target.** Expenses stay in the copy as a feature. |
| layer | No poultry suggestions | No poultry hints | n/a | n/a | **Skip.** "Laying" covers the intent. |
| chicken (alone) | Recipes | Restaurants and games | Egg, Inc. (563,721), Popeyes (511,687) | 8 | **Never alone.** Only as part of "chicken egg tracker". |

Other storefronts:
- UK, Canada and Australia all show "chicken egg tracker & flock" and "chicken & egg tracker" among the top "chicken egg" hints.
- In Canada and Australia it's hint 1.
- So the same primary keyword holds in other English-language stores.

## Website (this PR)

| Page | Before | After |
|---|---|---|
| Home `<title>` | `FlockNerd - Egg-ceptional Insights` (also set by a hard-coded `<title>` tag) | `Chicken Egg Tracker & Flock Manager \| FlockNerd` (47 chars) |
| Home description | Track your backyard flock's egg production, expenses, and health. Free for chicken, duck, and quail keepers. | Free chicken egg tracker for backyard flocks. Log daily eggs, feed and flock costs, breeds, and coop chores. For chickens, ducks, and quail. (140 chars) |
| Home H1 | Welcome to FlockNerd! | Chicken egg tracker for backyard flocks |
| About `<title>` | About - FlockNerd | Egg Tracker Built by a Chicken Keeper \| About FlockNerd (55) |
| About H1 | About FlockNerd | About FlockNerd, the egg tracker built by a chicken keeper |
| Blog `<title>` | Blog - FlockNerd | Backyard Chicken Keeping Blog \| FlockNerd (41) |
| Blog H1 | Blog | Backyard chicken keeping blog |
| Blog post `<title>` | `<post> - FlockNerd` | `<post> \| FlockNerd` (the post title already leads) |

The shorter home title variant is "Chicken Egg Tracker: FlockNerd" (30 chars). The longer one is used on the web because a page title has room for about 60 characters, and "flock manager" has its own hint evidence.

Home lead paragraph (replaces "Are you a backyard chicken, duck, or quail farmer... Look no further."):

> FlockNerd is a free egg tracker for people who keep chickens, ducks, or quail at home. Log each day's eggs, record feed and other costs, keep a profile for each breed in your flock, and see which coop chores are due today. Your counts turn into trends, so a drop in laying shows up early instead of getting lost in a spreadsheet.

FlockNerd has breed profiles, not per-hen profiles, so the copy says "breed".

## App Store, for the future native build (not written to App Store Connect)

**Current state, read from App Store Connect:**
- App 6842557735 has one locale, en-US.
- Name is "FlockNerd", with no subtitle and no keywords.
- Version 1.0 is in Prepare for Submission with an empty description.

Per the task, this proposal lives in this doc only.

| Field | Proposed | Chars |
|---|---|---|
| Title | Chicken Egg Tracker: FlockNerd | 30 / 30 |
| Subtitle | Backyard Flock & Coop Chores | 28 / 30 |
| Keywords | `poultry,hen,duck,quail,homestead,laying,log,expense,feed,counter,production,breed,keeper,manager` | 96 / 100 |

**Keyword field rules checked:**
- No word repeats the title or subtitle (chicken, egg, tracker, flocknerd, backyard, flock, coop, chores).
- No plurals, no repeats, no spaces after commas.
- No competitor brand names.

Apple combines words across the three fields, so "backyard chicken", "chicken egg tracker", "poultry tracker", "duck egg tracker", "quail egg tracker", "egg production tracker" and "flock manager" are all covered.

Description first paragraph (315 chars):

> FlockNerd is a free egg tracker for people who keep chickens, ducks, or quail at home. Log each day's eggs, record feed and other costs, keep a profile for each breed, and see which coop chores are due today. Your counts turn into trends, so a drop in laying shows up early instead of getting lost in a spreadsheet.
