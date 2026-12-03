export const PAGE_SIZE = 25;

/**
 * Turns rows read with `limit pageSize + 1` into one page of an infinite query.
 * The extra row only signals that another page exists; it is not returned.
 */
export function toPage<T>(
  rows: T[],
  cursor: number,
  pageSize: number = PAGE_SIZE,
): { items: T[]; nextCursor: number | null } {
  return {
    items: rows.slice(0, pageSize),
    nextCursor: rows.length > pageSize ? cursor + 1 : null,
  };
}
