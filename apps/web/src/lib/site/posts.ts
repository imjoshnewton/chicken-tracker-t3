/**
 * A post's front-matter date ("2024-09-17") as "September 17, 2024". The date is read and printed in UTC, so it never
 * shifts a day with the server's or reader's time zone.
 */
export function formatPostDate(date: string): string {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
