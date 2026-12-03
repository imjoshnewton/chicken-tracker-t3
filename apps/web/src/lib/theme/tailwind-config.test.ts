import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { DARK_VARIANT } from "./tokens";

type LoadedConfig = { darkMode: unknown; theme: { extend: { screens: Record<string, unknown> } } };
// Tailwind's own config loader (jiti), untyped internal module.
const { loadConfig } = createRequire(import.meta.url)("tailwindcss/lib/lib/load-config") as {
  loadConfig: (path: string) => LoadedConfig;
};

const configPath = join(import.meta.dir, "../../../tailwind.config.cjs");

describe("tailwind.config.cjs", () => {
  const config = loadConfig(configPath);

  test("wide breakpoint", () => {
    expect(config.theme.extend.screens.wide).toBe("780px");
  });
  test("dark variant excludes the legacy light island", () => {
    expect(config.darkMode).toEqual(["variant", DARK_VARIANT]);
  });
  test("no hex literals in the config", () => {
    expect(readFileSync(configPath, "utf8")).not.toMatch(/#[0-9A-Fa-f]{3,8}/);
  });
});
