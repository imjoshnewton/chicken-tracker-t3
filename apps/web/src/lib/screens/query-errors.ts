/** A tRPC query error as the screens read it: only its code matters here. */
export type QueryError = { data?: { code?: string } | null } | null | undefined;

/** The flock is someone else's, deleted or missing: a retry won't change that. */
export function isNotFound(error: QueryError): boolean {
  return error?.data?.code === "NOT_FOUND";
}

/** React Query `retry`: up to two retries, none for NOT_FOUND. */
export function retryUnlessNotFound(count: number, error: QueryError): boolean {
  return !isNotFound(error) && count < 2;
}
