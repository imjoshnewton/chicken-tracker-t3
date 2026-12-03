#!/usr/bin/env bun
/**
 * Checks the env a Release build would bundle, the way Expo loads it (production
 * mode: .env.production.local, .env.local, .env.production, .env, then the shell),
 * without printing any value.
 *
 *   bun --no-env-file scripts/check-release-env.ts
 *
 * (--no-env-file: Bun's own .env loading would otherwise mix in development files.)
 *
 * scripts/build-ios.sh --app-store runs this before archiving.
 */
import { parseProjectEnv } from "@expo/env";

import { releaseEnvProblems } from "./lib/releaseEnv";

const root = new URL("..", import.meta.url).pathname;
const { env, files } = parseProjectEnv(root, { mode: "production", silent: true });
const merged = { ...env, ...process.env };
const problems = releaseEnvProblems(merged);

console.log(`env files: ${files.length ? files.map((f) => f.replace(root, "")).join(", ") : "none"}`);
if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("✓ Clerk production key set; API is production");
