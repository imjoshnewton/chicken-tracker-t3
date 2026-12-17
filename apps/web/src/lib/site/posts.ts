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

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Drops a "# Title" line at the top of a post's body when it repeats the title, so the page has one H1. */
export function stripLeadingTitle(content: string, title: string): string {
  const match = /^\s*#\s+(.+?)\s*(?:\n+|$)/.exec(content);
  if (!match || squash(match[1] ?? "") !== squash(title)) return content;
  return content.slice(match[0].length);
}

/** True when the body's first paragraph already is the summary, so the page shouldn't print it twice as a lead. */
export function summaryOpensBody(content: string, summary: string): boolean {
  const first = content.trim().split(/\n\s*\n/)[0] ?? "";
  const a = squash(first);
  const b = squash(summary);
  return b.length > 0 && (a.startsWith(b) || b.startsWith(a)) && a.length > 0;
}
