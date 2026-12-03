/**
 * The App Store build number for a --app-store build: the UTC time as
 * YYYYMMDD.HHMMSS. CFBundleVersion is up to three period-separated integers,
 * so each part stays small, and every build gets a new one without editing
 * app.json. App Store Connect rejects a duplicate upload if two ever match.
 */
export function buildNumber(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const date = `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}`;
  const time = `${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}`;
  return `${date}.${time}`;
}
