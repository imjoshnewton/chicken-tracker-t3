import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink, loggerLink } from "@trpc/client";
import superjson from "superjson";

// Import AppRouter type from the shared api package
import type { AppRouter } from "@flocknerd/api";

export const trpc = createTRPCReact<AppRouter>();

const getBaseUrl = () => {
  // Use environment variable for API URL
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (url) return url;
  // Default to localhost for development
  return "http://localhost:3002";
};

export function getTRPCClient(getToken: () => Promise<string | null>) {
  // Demo mode (screenshots): built-in sample data, no network. A store build refuses it (scripts/lib/releaseEnv.ts).
  // Required lazily inside the gate, so a Release bundle (gate folded to false) carries no demo code or fixtures.
  if (process.env.EXPO_PUBLIC_DEMO === "1") {
    const { demoLink } = require("./demo/link") as typeof import("./demo/link");
    return trpc.createClient({ links: [demoLink()] });
  }
  return trpc.createClient({
    links: [
      loggerLink({
        enabled: (opts) =>
          __DEV__ || (opts.direction === "down" && opts.result instanceof Error),
      }),
      httpBatchLink({
        transformer: superjson,
        url: `${getBaseUrl()}/api/trpc`,
        async headers() {
          const token = await getToken();
          if (__DEV__) {
            console.log("[tRPC] token exists:", !!token, "length:", token?.length ?? 0);
          }
          return {
            Authorization: token ? `Bearer ${token}` : "",
          };
        },
      }),
    ],
  });
}
