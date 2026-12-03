import { describe, expect, it } from "bun:test";
import {
  AUTH_MESSAGES,
  clerkErrorMessage,
  completeSession,
  createAuthFlowGuard,
  isEmail,
  ssoOutcome,
  type AuthFlow,
} from "./signIn";

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("createAuthFlowGuard", () => {
  it("ignores a second flow while the first's setActive is pending, until navigation has run", async () => {
    const changes: (AuthFlow | null)[] = [];
    const guard = createAuthFlowGuard((f) => changes.push(f));
    const log: string[] = [];
    const activating = deferred();

    const first = guard.run("apple", async () => {
      log.push("auth");
      log.push("setActive:start");
      await activating.promise;
      log.push("setActive:done");
      expect(guard.busy()).toBe("apple");
      log.push("navigate");
    });

    expect(guard.busy()).toBe("apple");
    let secondCalled = false;
    const second = await guard.run("google", async () => {
      secondCalled = true;
    });
    expect(second).toBe("ignored");
    expect(secondCalled).toBe(false);

    await flush();
    expect(guard.busy()).toBe("apple");
    activating.resolve();
    expect(await first).toBe("done");
    expect(log).toEqual(["auth", "setActive:start", "setActive:done", "navigate"]);
    expect(guard.busy()).toBeNull();
    expect(changes).toEqual(["apple", null]);
  });

  it("claims the flow synchronously, before fn's first await", () => {
    const guard = createAuthFlowGuard(() => {});
    void guard.run("email", () => new Promise(() => {}));
    expect(guard.busy()).toBe("email");
  });

  it("is released after a rejection and runs the next flow", async () => {
    const guard = createAuthFlowGuard(() => {});
    await expect(
      guard.run("google", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(guard.busy()).toBeNull();
    let ran = false;
    expect(
      await guard.run("apple", async () => {
        ran = true;
      }),
    ).toBe("done");
    expect(ran).toBe(true);
  });

  it("holds 'email' through a sign-up verification (verify, setActive, navigate)", async () => {
    const guard = createAuthFlowGuard(() => {});
    const log: string[] = [];
    const activating = deferred();
    const verify = guard.run("email", async () => {
      log.push("verify");
      await Promise.resolve();
      log.push("setActive");
      await activating.promise;
      log.push("navigate");
    });
    await flush();
    expect(log).toEqual(["verify", "setActive"]);
    expect(guard.busy()).toBe("email");

    let appleCalled = false;
    expect(await guard.run("apple", async () => void (appleCalled = true))).toBe("ignored");
    expect(await guard.run("email", async () => void (appleCalled = true))).toBe("ignored");
    expect(appleCalled).toBe(false);

    activating.resolve();
    expect(await verify).toBe("done");
    expect(log).toEqual(["verify", "setActive", "navigate"]);
    expect(guard.busy()).toBeNull();
  });
});

describe("completeSession", () => {
  function deps(opts: { setActiveFails?: boolean; activating?: Promise<void> } = {}) {
    const log: string[] = [];
    return {
      log,
      deps: {
        setActive: async (id: string) => {
          log.push(`setActive:${id}:start`);
          if (opts.activating) await opts.activating;
          if (opts.setActiveFails) throw new Error("nope");
          log.push(`setActive:${id}:done`);
        },
        navigate: () => log.push("navigate"),
        toast: (m: string) => log.push(`toast:${m}`),
      },
    };
  }

  it("signedIn awaits setActive before navigating", async () => {
    const activating = deferred();
    const { log, deps: d } = deps({ activating: activating.promise });
    const done = completeSession({ createdSessionId: "sess_1" }, d, AUTH_MESSAGES.apple);
    await flush();
    expect(log).toEqual(["setActive:sess_1:start"]);
    activating.resolve();
    await done;
    expect(log).toEqual(["setActive:sess_1:start", "setActive:sess_1:done", "navigate"]);
  });

  it("incomplete toasts the incomplete message", async () => {
    const { log, deps: d } = deps();
    await completeSession(
      { createdSessionId: null, signUp: { status: "missing_requirements" } },
      d,
      AUTH_MESSAGES.google,
    );
    expect(log).toEqual([`toast:${AUTH_MESSAGES.incomplete}`]);
  });

  it("cancelled does nothing", async () => {
    const { log, deps: d } = deps();
    await completeSession({ createdSessionId: null }, d, AUTH_MESSAGES.apple);
    expect(log).toEqual([]);
  });

  it("a throwing setActive toasts the failure and doesn't navigate", async () => {
    const { log, deps: d } = deps({ setActiveFails: true });
    await completeSession({ createdSessionId: "sess_2" }, d, AUTH_MESSAGES.apple);
    expect(log).toEqual(["setActive:sess_2:start", `toast:${AUTH_MESSAGES.apple}`]);
  });
});

describe("ssoOutcome", () => {
  it("maps a session to signedIn", () => {
    expect(ssoOutcome({ createdSessionId: "sess_1" })).toBe("signedIn");
  });
  it("maps a sign-up missing requirements to incomplete", () => {
    expect(ssoOutcome({ createdSessionId: null, signUp: { status: "missing_requirements" } })).toBe(
      "incomplete",
    );
  });
  it("maps no session to cancelled", () => {
    expect(ssoOutcome({ createdSessionId: null })).toBe("cancelled");
  });
});

describe("isEmail", () => {
  it("accepts a trimmed address", () => {
    expect(isEmail(" a@b.co ")).toBe(true);
  });
  it("rejects incomplete or spaced addresses", () => {
    expect(isEmail("a@b")).toBe(false);
    expect(isEmail("a b@c.d")).toBe(false);
    expect(isEmail("")).toBe(false);
  });
});

describe("clerkErrorMessage", () => {
  it("uses a Clerk error's long message", () => {
    const e = { errors: [{ code: "form_password_incorrect", message: "short", longMessage: "Password is incorrect. Try again." }] };
    expect(clerkErrorMessage(e, "fallback")).toBe("Password is incorrect. Try again.");
  });
  it("falls back for a plain Error", () => {
    expect(clerkErrorMessage(new Error("network"), "fallback")).toBe("fallback");
  });
});

describe("AUTH_MESSAGES", () => {
  it("pins the copy", () => {
    expect(AUTH_MESSAGES).toEqual({
      apple: "Couldn't sign in with Apple. Try again.",
      google: "Couldn't sign in with Google. Try again.",
      incomplete: "Couldn't finish creating your account. Try email instead.",
      email: "Enter your email address.",
      password: "Enter your password.",
      signIn: "Couldn't sign in. Check your email and password.",
      code: "Couldn't verify that code. Try again.",
    });
  });
});
