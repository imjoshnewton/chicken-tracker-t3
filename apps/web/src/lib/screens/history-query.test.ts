import { describe, expect, test } from "bun:test";
import type { InfiniteData, InfiniteQueryObserverResult } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { isAlreadyDeleted, snapshotOf } from "./history-query";

type Result = InfiniteQueryObserverResult<InfiniteData<{ items: unknown[] }, number>, Error>;

describe("snapshotOf", () => {
  test("copies the six paging fields", () => {
    const r = {
      data: { pages: [{ items: [] }, { items: [] }], pageParams: [0, 1] },
      hasNextPage: true,
      isFetching: true,
      isFetchingNextPage: true,
      isFetchNextPageError: false,
      isError: false,
    } as unknown as Result;
    expect(snapshotOf(r)).toEqual({
      pages: 2,
      hasNextPage: true,
      isFetching: true,
      isFetchingNextPage: true,
      isFetchNextPageError: false,
      isError: false,
    });
  });

  test("no data is zero pages", () => {
    const r = {
      data: undefined,
      hasNextPage: false,
      isFetching: false,
      isFetchingNextPage: false,
      isFetchNextPageError: true,
      isError: true,
    } as unknown as Result;
    expect(snapshotOf(r)).toEqual({
      pages: 0,
      hasNextPage: false,
      isFetching: false,
      isFetchingNextPage: false,
      isFetchNextPageError: true,
      isError: true,
    });
  });
});

describe("isAlreadyDeleted", () => {
  const serverError = (code: string) =>
    TRPCClientError.from({ error: { message: "x", code: -32004, data: { code, httpStatus: 404 } } });

  test("a NOT_FOUND from the server means the row is already gone", () => {
    expect(isAlreadyDeleted(serverError("NOT_FOUND"))).toBe(true);
  });

  test("any other failure is a real error", () => {
    expect(isAlreadyDeleted(serverError("BAD_REQUEST"))).toBe(false);
    expect(isAlreadyDeleted(new Error())).toBe(false);
    expect(isAlreadyDeleted({ data: { code: "NOT_FOUND" } })).toBe(false);
    expect(isAlreadyDeleted(undefined)).toBe(false);
  });
});
