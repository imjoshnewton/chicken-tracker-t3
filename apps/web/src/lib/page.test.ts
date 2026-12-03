import { describe, expect, test } from "bun:test";
import { PAGE_SIZE, toPage } from "./page";

const rows = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("toPage", () => {
  test("page size is 25", () => {
    expect(PAGE_SIZE).toBe(25);
  });

  test("26 rows at cursor 0 give 25 items and a next cursor of 1", () => {
    const page = toPage(rows(26), 0);
    expect(page.items).toEqual(rows(25));
    expect(page.nextCursor).toBe(1);
  });

  test("25 rows is the last page", () => {
    const page = toPage(rows(25), 0);
    expect(page.items).toHaveLength(25);
    expect(page.nextCursor).toBeNull();
  });

  test("no rows is an empty last page", () => {
    expect(toPage([], 0)).toEqual({ items: [], nextCursor: null });
  });

  test("26 rows at cursor 3 give a next cursor of 4", () => {
    expect(toPage(rows(26), 3).nextCursor).toBe(4);
  });

  test("a custom page size is respected", () => {
    expect(toPage(rows(3), 0, 2)).toEqual({ items: [0, 1], nextCursor: 1 });
  });
});
