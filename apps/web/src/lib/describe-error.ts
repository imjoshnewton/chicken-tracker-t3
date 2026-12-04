/**
 * An error reduced to `name: message` for the logs. Error objects can carry request headers, payloads or
 * query parameters; only the name and message survive here. A failed query's parameters (Drizzle puts them
 * in the message after `params:`) are dropped, and a wrapped cause is named one level deep.
 */
export function describeError(error: unknown, depth = 0): string {
  if (!(error instanceof Error)) return String(error);
  const message = error.message.split("\nparams:")[0]!;
  const text = `${error.name}: ${message}`;
  if (depth === 0 && error.cause !== undefined && error.cause !== null) {
    return `${text} (cause: ${describeError(error.cause, depth + 1)})`;
  }
  return text;
}
