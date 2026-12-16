import { describe, expect, it } from "bun:test";

import { PRODUCTION_API_URL, demoEnvProblems, releaseEnvProblems } from "./releaseEnv";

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

  it("rejects demo mode, so sample data never ships", () => {
    const valid = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abc", EXPO_PUBLIC_API_URL: PRODUCTION_API_URL };
    const problems = releaseEnvProblems({ ...valid, EXPO_PUBLIC_DEMO: "1" });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("EXPO_PUBLIC_DEMO");
    expect(releaseEnvProblems({ ...valid, EXPO_PUBLIC_DEMO: "0" })).toHaveLength(1);
    expect(releaseEnvProblems({ ...valid, EXPO_PUBLIC_DEMO: "" })).toEqual([]);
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

describe("demoEnvProblems (every Release build, Diawi included)", () => {
  it("accepts demo mode unset or empty, whatever the Clerk key and API", () => {
    expect(demoEnvProblems({})).toEqual([]);
    expect(demoEnvProblems({ EXPO_PUBLIC_DEMO: "" })).toEqual([]);
    expect(
      demoEnvProblems({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_abc", EXPO_PUBLIC_API_URL: "http://localhost:3002" }),
    ).toEqual([]);
  });

  it("refuses any demo value", () => {
    for (const value of ["1", "0", "true"]) {
      const problems = demoEnvProblems({ EXPO_PUBLIC_DEMO: value });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("EXPO_PUBLIC_DEMO");
    }
  });
});
