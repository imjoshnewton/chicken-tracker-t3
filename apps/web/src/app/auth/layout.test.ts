import { describe, expect, mock, test } from "bun:test";

import { parseAppearance } from "@flocknerd/shared";

let cookieValue: string | undefined;

mock.module("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "fn-appearance" && cookieValue !== undefined ? { value: cookieValue } : undefined),
  }),
}));
mock.module("../../components/shell/AppearanceProvider", () => ({ AppearanceProvider: () => null }));

const AuthLayout = (await import("./layout")).default;

const initial = async () => {
  const element = (await AuthLayout({ children: null })) as { props: { initial: unknown } };
  return element.props.initial;
};

describe("auth layout appearance", () => {
  test("reads the appearance cookie", async () => {
    cookieValue = "dark";
    expect(await initial()).toBe("dark");
  });

  test("no cookie gives the default", async () => {
    cookieValue = undefined;
    expect(await initial()).toBe(parseAppearance(undefined));
  });

  test("an unknown value is parsed like any other", async () => {
    cookieValue = "bogus";
    expect(await initial()).toBe(parseAppearance("bogus"));
  });
});
