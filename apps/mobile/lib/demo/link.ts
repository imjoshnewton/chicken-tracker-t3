import type { AppRouter } from "@flocknerd/api";
import { todayDateOnly } from "@flocknerd/shared";
import { TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";

import { demoMutationResponse, demoResponse } from "./fixtures";

/**
 * Demo mode's terminating link (EXPO_PUBLIC_DEMO=1): answers every operation from the built-in fixtures, with no
 * network. Queries get `demoResponse` as of the device's local today; a query with no fixture errors with its path,
 * so a missing fixture shows in a capture instead of hanging. Mutations succeed as no-ops. Values are already
 * decoded (no superjson).
 */
export function demoLink(): TRPCLink<AppRouter> {
  return () =>
    ({ op }) =>
      observable((observer) => {
        queueMicrotask(() => {
          try {
            const today = todayDateOnly();
            const data =
              op.type === "mutation"
                ? demoMutationResponse(op.path, op.input, today)
                : demoResponse(op.path, op.input, today);
            if (data === undefined) {
              observer.error(TRPCClientError.from(new Error(`Demo mode has no fixture for ${op.path}`)));
              return;
            }
            observer.next({ result: { type: "data", data } });
            observer.complete();
          } catch (error) {
            observer.error(TRPCClientError.from(error instanceof Error ? error : new Error(String(error))));
          }
        });
        return () => {};
      });
}
