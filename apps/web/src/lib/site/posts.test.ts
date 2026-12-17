import { describe, expect, test } from "bun:test";

import { formatPostDate } from "./posts";

describe("formatPostDate", () => {
  test("prints the front-matter day, whatever the time zone", () => {
    expect(formatPostDate("2024-09-17")).toBe("September 17, 2024");
    expect(formatPostDate("2023-01-01")).toBe("January 1, 2023");
  });
});

import { stripLeadingTitle, summaryOpensBody } from "./posts";

describe("stripLeadingTitle", () => {
  test("drops a leading H1 that repeats the title", () => {
    expect(stripLeadingTitle("# 5 Tips for Beginners\n\nBody.", "5 Tips for Beginners")).toBe("Body.");
    expect(stripLeadingTitle("\n#  5 Tips for Beginners \nBody.", "5 Tips for Beginners")).toBe("Body.");
  });
  test("keeps a different heading and H2s", () => {
    expect(stripLeadingTitle("# Something else\n\nBody.", "5 Tips")).toBe("# Something else\n\nBody.");
    expect(stripLeadingTitle("## 5 Tips\n\nBody.", "5 Tips")).toBe("## 5 Tips\n\nBody.");
  });
});

describe("summaryOpensBody", () => {
  test("spots a summary that is the first paragraph, whatever the wrapping", () => {
    expect(summaryOpensBody("As the leaves fell,\nthe hens stopped.\n\nMore.", "As the leaves fell, the hens stopped.")).toBe(true);
  });
  test("is false for a different opening or a heading", () => {
    expect(summaryOpensBody("Raising chickens is fun.\n\nMore.", "As fun and rewarding as it is.")).toBe(false);
    expect(summaryOpensBody("## Keeping it simple\n\nText.", "With so many breeds.")).toBe(false);
    expect(summaryOpensBody("", "Anything")).toBe(false);
    // The opening holds only part of the summary: keep the lead so its second sentence isn't lost.
    expect(summaryOpensBody("Keep water fresh.\n\nMore.", "Keep water fresh. Replace frozen water in winter.")).toBe(false);
  });
});
