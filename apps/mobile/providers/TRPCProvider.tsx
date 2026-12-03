import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@clerk/clerk-expo";
import { pendingHistoryEdits, watchHistoryFetches } from "../lib/historyEdits";
import { trpc, getTRPCClient } from "../lib/trpc";

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const { getToken } = useAuth();

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000,
            retry: 2,
          },
        },
      })
  );

  const [trpcClient] = useState(() => getTRPCClient(getToken));

  // An edited row History hasn't re-read stays locked until a full History fetch of its flock succeeds.
  useEffect(() => watchHistoryFetches(queryClient, pendingHistoryEdits), [queryClient]);

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  );
}
