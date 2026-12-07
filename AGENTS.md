# FlockNerd

Read [docs/ROADMAP.md](docs/ROADMAP.md) before starting work. It is the status of the redesign and the list of what to do next. Specs and plans under `docs/` keep their screen rules; their checkboxes are not a live status. Files marked superseded in the roadmap are historical.

## Stack

Bun workspaces and Turborepo (`packageManager` is `bun@1.3.5`).

- `apps/web` (`@flocknerd/web`): Next.js 16 App Router, React 19, Tailwind, Clerk, tRPC 11, Drizzle. The live schema is `apps/web/src/lib/db/schema-postgres.ts` (Postgres, `flocknerd_` tables). Queries go repository (`apps/web/src/data/`) → service → tRPC router or server action.
- `apps/mobile` (`@flocknerd/mobile`): Expo SDK 54, Expo Router, Clerk, tRPC. It calls the web app's tRPC API only.
- `packages/shared` (`@flocknerd/shared`): tokens, date helpers, and screen logic used by both apps.
- `packages/api` (`@flocknerd/api`): the tRPC `AppRouter` type and client helpers.

`apps/web/prisma/schema.prisma` and `apps/web/src/lib/db/schema.ts` (the MySQL Drizzle schema) are leftovers. Nothing imports the Prisma client. `next-pwa` is not wired in `apps/web/next.config.mjs`. Photo bytes go to Firebase Storage.

## Commands

From the repo root, after `bun install`:

| Task | Command |
|---|---|
| Web dev server (port 3002) | `bun run dev:web` |
| Web production build | `bun run build` |
| Web lint | `bun run lint` |
| Web typecheck | `cd apps/web && bunx tsc --noEmit` |
| Web tests | `cd apps/web && bun test <file>` (one file per run; there is no `test` script) |
| Shared tests | `cd packages/shared && bun test` |
| Shared and api typecheck | `bun run type-check` |
| Mobile typecheck | `cd apps/mobile && bunx tsc --noEmit` |
| Mobile tests | `cd apps/mobile && bun test` |
| Mobile dev | `cd apps/mobile && bun run ios` with `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` and `EXPO_PUBLIC_API_URL` (see `apps/mobile/README.md`) |
| iOS release build | `bun run mobile:build:ios` |

`bun run dev` starts the web app only. The mobile package has no `dev` script. Database scripts (`db:migrate`, `migrations:generate`, `db:studio`, `db:check`, and the rest) live in `apps/web/package.json` and run from `apps/web`.

## Dates

Calendar days are `YYYY-MM-DD` strings, stored and compared in UTC. The client sends "today". Do not parse a date-only string with `new Date("YYYY-MM-DD")`.

## Layout

- `apps/web/src/app/(site)/` — public site
- `apps/web/src/app/app/` — signed-in app (`/app` is Today)
- `apps/web/src/server/trpc/router/` — tRPC routers
- `apps/mobile/app/` — Expo Router screens
- `docs/redesign/` — Homestead mockups and the design handoff
- `docs/superpowers/` — the December 2026 implementation plans
