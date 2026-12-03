import { describe, expect, it } from "bun:test";

import { PRODUCTION_API_URL, releaseEnvProblems } from "./releaseEnv";

describe("releaseEnvProblems", () => {
  it("accepts a live key with the production API", () => {
    expect(
      releaseEnvProblems({
        EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abc",
        EXPO_PUBLIC_API_URL: `${PRODUCTION_API_URL}/`,
      }),
    ).toEqual([]);
  });

  it("rejects a missing API URL, since the app would fall back to localhost", () => {
    const problems = releaseEnvProblems({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abc" });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("localhost");
  });

  it("rejects a missing or test key without echoing it", () => {
    expect(releaseEnvProblems({ EXPO_PUBLIC_API_URL: PRODUCTION_API_URL })).toHaveLength(1);
    const [p] = releaseEnvProblems({
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_secretish",
      EXPO_PUBLIC_API_URL: PRODUCTION_API_URL,
    });
    expect(p).toContain("not a production key");
    expect(p).not.toContain("secretish");
  });

  it("rejects a non-production API", () => {
    expect(
      releaseEnvProblems({
        EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abc",
        EXPO_PUBLIC_API_URL: "http://localhost:3000",
      }),
    ).toHaveLength(1);
  });
});
