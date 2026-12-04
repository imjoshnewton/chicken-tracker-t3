import { beforeEach, describe, expect, mock, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { ACCOUNT_DELETION_PENDING, MISSING_ACCOUNT_MESSAGE } from "@flocknerd/shared";

// The write procedures, called through their routers: auth, the caller's
// identity and the input schemas. The services are mocked.
const updateLog = mock(async (..._args: unknown[]) => ({ id: "l1" }));
const updateExpense = mock(async (..._args: unknown[]) => ({ id: "e1" }));

const createTaskForUser = mock(async (..._args: unknown[]) => ({ id: "t1" }));

const createBreedPhotoUpload = mock(async (..._args: unknown[]) => ({
  uploadUrl: "https://signed",
  headers: {},
  downloadUrl: "https://download",
  expiresAt: "2026-12-03T12:10:00.000Z",
}));

const confirmBreedPhotoUpload = mock(async (..._args: unknown[]) => ({ downloadUrl: "https://download" }));

const onboardingStatus = {
  needsOnboarding: true,
  unlockedStep: 2,
  flockMissing: false,
  context: {},
  flock: null,
};
const getOnboardingStatus = mock(async (..._args: unknown[]) => onboardingStatus);
const saveWelcomeContext = mock(async (..._args: unknown[]) => ({ currentStep: 2, context: {} }));
const saveFirstFlock = mock(async (..._args: unknown[]) => ({ currentStep: 3, flockId: "f1", context: {} }));
const saveBreedGroupsForUser = mock(async (..._args: unknown[]) => ({ currentStep: 4, flockId: "f1", context: {} }));
const saveFirstEggLogForUser = mock(async (..._args: unknown[]) => ({ currentStep: 5, context: {} }));
const resetOnboardingFlock = mock(async (..._args: unknown[]) => ({ reset: true }));
const completeOnboardingForUser = mock(async (..._args: unknown[]) => ({ completedAt: "2026-12-03T10:00:00.000Z" }));

const deleteAccount = mock(async (..._args: unknown[]) => ({ revocation: "revoked", completion: "scheduled" }));
const resumeAccountDeletion = mock(async (..._args: unknown[]) => ({ revocation: null, completion: "done" }));

mock.module("@lib/db", () => ({ db: {}, sql: {} }));
mock.module("../../../services/account.service", () => ({ deleteAccount, resumeAccountDeletion }));
mock.module("../../../services/users.service", () => ({}));
mock.module("../../../services/notifications.service", () => ({}));
mock.module("../../../services/onboarding.service", () => ({
  getOnboardingStatus,
  saveWelcomeContext,
  saveFirstFlock,
  saveBreedGroupsForUser,
  saveFirstEggLogForUser,
  resetOnboardingFlock,
  completeOnboardingForUser,
}));
mock.module("../../../services/logs.service", () => ({ updateLog }));
mock.module("../../../services/expenses.service", () => ({ updateExpense }));
mock.module("../../../services/tasks.service", () => ({ createTaskForUser }));
mock.module("../../../services/breeds.service", () => ({}));
mock.module("../../../services/photos.service", () => ({ createBreedPhotoUpload, confirmBreedPhotoUpload }));

const { logsRouter } = await import("./logs");
const { expensesRouter } = await import("./expenses");
const { tasksRouter } = await import("./tasks");
const { breedsRouter } = await import("./breeds");
const { onboardingRouter } = await import("./onboarding");
const { authRouter } = await import("./auth");
const { router, signedInProcedure } = await import("../trpc");

/** Resolves the session user for the known Clerk ids (`clerk_dead` is tombstoned), nobody otherwise. */
const fakeDb = (clerkId: string | null) => ({
  select: () => ({
    from: () => ({
      where: () => ({
        limit: async () =>
          clerkId === "clerk_u1"
            ? [{ id: "u1" }]
            : clerkId === "clerk_dead"
              ? [{ id: "u9", deletionRequestedAt: "2026-12-03 10:00:00.000" }]
              : [],
      }),
    }),
  }),
});

const ctx = (userId: string | null) => ({ auth: { userId }, db: fakeDb(userId) }) as never;
const logs = (userId: string | null = "clerk_u1") => logsRouter.createCaller(ctx(userId));
const expenses = (userId: string | null = "clerk_u1") => expensesRouter.createCaller(ctx(userId));
const tasks = (userId: string | null = "clerk_u1") => tasksRouter.createCaller(ctx(userId));
const breeds = (userId: string | null = "clerk_u1") => breedsRouter.createCaller(ctx(userId));
const onboarding = (userId: string | null = "clerk_u1") => onboardingRouter.createCaller(ctx(userId));
const auth = (userId: string | null = "clerk_u1") => authRouter.createCaller(ctx(userId));

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TRPCError);
  return (error as TRPCError).code;
}

const badDates: unknown[] = ["2026-02-30", "2026-12-1", "2026-12-01T00:00:00Z", new Date(2026, 11, 1)];

describe("logs.updateLog", () => {
  const valid = { id: "l1", date: "2026-12-01", count: 4, breedId: null, notes: "" };

  beforeEach(() => updateLog.mockClear());

  test("a tombstoned account is FORBIDDEN and the service is never called", async () => {
    const error = await logs("clerk_dead").updateLog(valid).catch((e: unknown) => e as TRPCError);
    expect(error).toBeInstanceOf(TRPCError);
    expect(error).toMatchObject({ code: "FORBIDDEN", message: ACCOUNT_DELETION_PENDING });
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("an unknown Clerk id is UNAUTHORIZED with the missing-account message", async () => {
    const error = await logs("clerk_unknown").updateLog(valid).catch((e: unknown) => e as TRPCError);
    expect(error).toMatchObject({ code: "UNAUTHORIZED", message: MISSING_ACCOUNT_MESSAGE });
  });

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(logs(null).updateLog(valid))).toBe("UNAUTHORIZED");
    expect(await code(logs("clerk_unknown").updateLog(valid))).toBe("UNAUTHORIZED");
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await logs().updateLog({ ...valid, userId: "u2" } as never);
    expect(updateLog.mock.calls[0]?.[1]).toBe("u1");
    expect(updateLog.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(logs().updateLog({ ...valid, id: "" }))).toBe("BAD_REQUEST");
    expect(await code(logs().updateLog({ ...valid, breedId: "" }))).toBe("BAD_REQUEST");
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("only real YYYY-MM-DD dates pass", async () => {
    for (const date of badDates) {
      expect(await code(logs().updateLog({ ...valid, date } as never))).toBe("BAD_REQUEST");
    }
    expect(updateLog).not.toHaveBeenCalled();
  });

  test("count is a whole number from 0 to 999", async () => {
    for (const count of [-1, 1000, 1.5]) {
      expect(await code(logs().updateLog({ ...valid, count }))).toBe("BAD_REQUEST");
    }
    expect(updateLog).not.toHaveBeenCalled();
    await logs().updateLog({ ...valid, count: 0 });
    await logs().updateLog({ ...valid, count: 999 });
    expect(updateLog).toHaveBeenCalledTimes(2);
  });

  test("notes are at most 500 characters", async () => {
    expect(await code(logs().updateLog({ ...valid, notes: "a".repeat(501) }))).toBe("BAD_REQUEST");
    expect(updateLog).not.toHaveBeenCalled();
    await logs().updateLog({ ...valid, notes: "a".repeat(500) });
    expect(updateLog).toHaveBeenCalledTimes(1);
  });
});

describe("expenses.updateExpense", () => {
  const valid = { id: "e1", date: "2026-12-01", amount: 12.5, category: "feed", memo: "" };

  beforeEach(() => updateExpense.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(expenses(null).updateExpense(valid))).toBe("UNAUTHORIZED");
    expect(await code(expenses("clerk_unknown").updateExpense(valid))).toBe("UNAUTHORIZED");
    expect(updateExpense).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await expenses().updateExpense({ ...valid, userId: "u2" } as never);
    expect(updateExpense.mock.calls[0]?.[1]).toBe("u1");
    expect(updateExpense.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(expenses().updateExpense({ ...valid, id: "" }))).toBe("BAD_REQUEST");
    expect(await code(expenses().updateExpense({ ...valid, amount: "12" } as never))).toBe("BAD_REQUEST");
    expect(updateExpense).not.toHaveBeenCalled();
  });

  test("only real YYYY-MM-DD dates pass", async () => {
    for (const date of badDates) {
      expect(await code(expenses().updateExpense({ ...valid, date } as never))).toBe("BAD_REQUEST");
    }
    expect(updateExpense).not.toHaveBeenCalled();
  });

  test("amount takes any number createExpense takes, so a legacy expense can be saved", async () => {
    for (const amount of [0, -1, 1_000_000.01, 1_000_000]) {
      await expenses().updateExpense({ ...valid, amount });
      expect(updateExpense.mock.calls.at(-1)?.[0]).toMatchObject({ amount });
    }
    expect(updateExpense).toHaveBeenCalledTimes(4);
    expect(await code(expenses().updateExpense({ ...valid, amount: Number.NaN }))).toBe("BAD_REQUEST");
    expect(updateExpense).toHaveBeenCalledTimes(4);
  });

  test("memo is at most 500 characters", async () => {
    expect(await code(expenses().updateExpense({ ...valid, memo: "a".repeat(501) }))).toBe("BAD_REQUEST");
    expect(updateExpense).not.toHaveBeenCalled();
    await expenses().updateExpense({ ...valid, memo: "a".repeat(500) });
    expect(updateExpense).toHaveBeenCalledTimes(1);
  });

  test("category takes any text createExpense can store: empty, or up to the 255-character column", async () => {
    for (const category of ["", "   ", "a".repeat(255), ` ${"a".repeat(255)} `]) {
      await expenses().updateExpense({ ...valid, category });
    }
    expect(updateExpense).toHaveBeenCalledTimes(4);
    expect(await code(expenses().updateExpense({ ...valid, category: "a".repeat(256) }))).toBe("BAD_REQUEST");
    expect(updateExpense).toHaveBeenCalledTimes(4);
  });
});

describe("tasks.createTask", () => {
  const valid = {
    flockId: "f1",
    title: "Clean coop",
    description: "",
    dueDate: new Date(2026, 11, 4),
    recurrence: "",
  };

  beforeEach(() => createTaskForUser.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(tasks(null).createTask(valid))).toBe("UNAUTHORIZED");
    expect(await code(tasks("clerk_unknown").createTask(valid))).toBe("UNAUTHORIZED");
    expect(createTaskForUser).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await tasks().createTask({ ...valid, userId: "u2" } as never);
    expect(createTaskForUser.mock.calls[0]?.[1]).toBe("u1");
    expect(createTaskForUser.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(tasks().createTask({ ...valid, flockId: "" }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
  });

  test("title is 1 to 255 characters after trimming", async () => {
    for (const title of ["", "   ", "a".repeat(256)]) {
      expect(await code(tasks().createTask({ ...valid, title }))).toBe("BAD_REQUEST");
    }
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask({ ...valid, title: ` ${"a".repeat(255)} ` });
    expect(createTaskForUser.mock.calls[0]?.[0]).toMatchObject({ title: "a".repeat(255) });
  });

  test("description is at most 255 characters", async () => {
    expect(await code(tasks().createTask({ ...valid, description: "a".repeat(256) }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask({ ...valid, description: "a".repeat(255) });
    expect(createTaskForUser).toHaveBeenCalledTimes(1);
  });

  test("dueDate must be a Date, not a string", async () => {
    expect(await code(tasks().createTask({ ...valid, dueDate: "2026-12-04" } as never))).toBe("BAD_REQUEST");
    expect(await code(tasks().createTask({ ...valid, dueDate: new Date("nope") }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask(valid);
    expect(createTaskForUser).toHaveBeenCalledTimes(1);
  });

  test("recurrence is at most 16 characters", async () => {
    expect(await code(tasks().createTask({ ...valid, recurrence: "a".repeat(17) }))).toBe("BAD_REQUEST");
    expect(createTaskForUser).not.toHaveBeenCalled();
    await tasks().createTask({ ...valid, recurrence: "a".repeat(16) });
    expect(createTaskForUser).toHaveBeenCalledTimes(1);
  });
});

describe("breeds.createPhotoUpload", () => {
  const valid = { flockId: "f1", breedId: "b1", contentType: "image/jpeg", size: 1024 };

  beforeEach(() => createBreedPhotoUpload.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(breeds(null).createPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(await code(breeds("clerk_unknown").createPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    await breeds().createPhotoUpload({ ...valid, userId: "u2" } as never);
    expect(createBreedPhotoUpload.mock.calls[0]?.[1]).toBe("u1");
    expect(createBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(valid);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(breeds().createPhotoUpload({ ...valid, flockId: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().createPhotoUpload({ ...valid, breedId: "" }))).toBe("BAD_REQUEST");
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("only uploadable image types pass", async () => {
    for (const contentType of ["image/heic", "text/plain"]) {
      expect(await code(breeds().createPhotoUpload({ ...valid, contentType }))).toBe("BAD_REQUEST");
    }
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("size is a whole number from 1 byte to 5 MB", async () => {
    for (const size of [0, 5242881, 1.5]) {
      expect(await code(breeds().createPhotoUpload({ ...valid, size }))).toBe("BAD_REQUEST");
    }
    expect(createBreedPhotoUpload).not.toHaveBeenCalled();
    await breeds().createPhotoUpload({ ...valid, size: 5242880 });
    expect(createBreedPhotoUpload).toHaveBeenCalledTimes(1);
  });

  test("breedId is optional for a breed that isn't saved yet", async () => {
    const { breedId: _omit, ...draft } = valid;
    await breeds().createPhotoUpload(draft);
    expect(createBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(draft);
  });
});

describe("breeds.confirmPhotoUpload", () => {
  const valid = { flockId: "f1", breedId: "b1", path: "uploads/u1/flocks/f1/breeds/b1-abc.jpg" };

  beforeEach(() => confirmBreedPhotoUpload.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(breeds(null).confirmPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(await code(breeds("clerk_unknown").confirmPhotoUpload(valid))).toBe("UNAUTHORIZED");
    expect(confirmBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("the service gets the session user, never one from the input", async () => {
    const result = await breeds().confirmPhotoUpload({ ...valid, userId: "u2" } as never);
    expect(confirmBreedPhotoUpload.mock.calls[0]?.[1]).toBe("u1");
    expect(confirmBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(valid);
    expect(result).toEqual({ downloadUrl: "https://download" });
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    expect(await code(breeds().confirmPhotoUpload({ ...valid, flockId: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().confirmPhotoUpload({ ...valid, breedId: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().confirmPhotoUpload({ ...valid, path: "" }))).toBe("BAD_REQUEST");
    expect(await code(breeds().confirmPhotoUpload({ ...valid, path: "a".repeat(1025) }))).toBe("BAD_REQUEST");
    expect(confirmBreedPhotoUpload).not.toHaveBeenCalled();
  });

  test("breedId is optional for a breed that isn't saved yet", async () => {
    const { breedId: _omit, ...draft } = valid;
    await breeds().confirmPhotoUpload(draft);
    expect(confirmBreedPhotoUpload.mock.calls[0]?.[0]).toEqual(draft);
  });
});

describe("onboarding", () => {
  const welcome = { setupIntent: "starting_fresh", primaryGoal: "egg_tracking" } as const;
  const firstFlock = { name: "Hens", description: "", type: "chickens" };
  const group = { name: "Girls", breed: "Orpington", description: "", count: 3, averageProduction: 0.7 };
  const eggLog = { skipped: false, date: "2026-12-03", count: 4 };
  const services = [
    getOnboardingStatus,
    saveWelcomeContext,
    saveFirstFlock,
    saveBreedGroupsForUser,
    saveFirstEggLogForUser,
    resetOnboardingFlock,
    completeOnboardingForUser,
  ];

  /** Each procedure with a valid input and the service it calls. */
  const procedures = [
    ["getState", undefined, getOnboardingStatus],
    ["saveWelcome", welcome, saveWelcomeContext],
    ["saveFirstFlock", firstFlock, saveFirstFlock],
    ["saveBreedGroups", { groups: [group] }, saveBreedGroupsForUser],
    ["saveFirstEggLog", eggLog, saveFirstEggLogForUser],
    ["resetFlock", undefined, resetOnboardingFlock],
    ["finish", undefined, completeOnboardingForUser],
  ] as const;

  const call = (userId: string | null, name: (typeof procedures)[number][0], input?: unknown) =>
    (onboarding(userId) as unknown as Record<string, (input?: unknown) => Promise<unknown>>)[name]!(input);

  beforeEach(() => {
    for (const m of services) m.mockClear();
  });

  test.each(procedures)("%s: no session is UNAUTHORIZED and the service is never called", async (name, input, service) => {
    expect(await code(call(null, name, input))).toBe("UNAUTHORIZED");
    expect(await code(call("clerk_unknown", name, input))).toBe("UNAUTHORIZED");
    expect(service).not.toHaveBeenCalled();
  });

  test.each(procedures)("%s: the service gets the session user, never one from the input", async (name, input, service) => {
    await call("clerk_u1", name, input === undefined ? { userId: "u2" } : { ...input, userId: "u2" });
    expect(service.mock.calls[0]?.[0]).toBe("u1");
    if (input !== undefined) expect(service.mock.calls[0]?.[1]).toEqual(input);
    else expect(service.mock.calls[0]).toEqual(["u1"]);
  });

  test("a schema violation is BAD_REQUEST and the service is never called", async () => {
    const bad: Array<[(typeof procedures)[number][0], unknown]> = [
      ["saveWelcome", { ...welcome, setupIntent: "x" }],
      ["saveFirstFlock", { ...firstFlock, name: "   " }],
      ["saveBreedGroups", { groups: [] }],
      ["saveBreedGroups", { groups: Array.from({ length: 9 }, () => group) }],
      ["saveBreedGroups", { groups: [{ ...group, count: 0 }] }],
      ["saveFirstEggLog", { skipped: false, count: 4 }],
      ["saveFirstEggLog", { skipped: false, date: "2026-02-30", count: 4 }],
    ];
    for (const [name, input] of bad) {
      expect(await code(call("clerk_u1", name, input))).toBe("BAD_REQUEST");
    }
    for (const m of services) expect(m).not.toHaveBeenCalled();
  });

  test("results: unlockedStep is the service's currentStep", async () => {
    expect(await onboarding().getState()).toEqual(onboardingStatus);
    expect(await onboarding().saveWelcome(welcome)).toEqual({ unlockedStep: 2 });
    expect(await onboarding().saveFirstFlock(firstFlock)).toEqual({ unlockedStep: 3, flockId: "f1" });
    expect(await onboarding().saveBreedGroups({ groups: [group] })).toEqual({ unlockedStep: 4, flockId: "f1" });
    expect(await onboarding().saveFirstEggLog(eggLog)).toEqual({ unlockedStep: 5 });
    expect(await onboarding().resetFlock()).toEqual({ reset: true });
    expect(await onboarding().finish()).toEqual({ completedAt: "2026-12-03T10:00:00.000Z" });
  });

  test("a skipped first egg log needs no date or count", async () => {
    expect(await onboarding().saveFirstEggLog({ skipped: true })).toEqual({ unlockedStep: 5 });
    expect(saveFirstEggLogForUser.mock.calls[0]?.[1]).toMatchObject({ skipped: true });
  });

  test("the first egg log's day reaches the service as sent, whatever the server's zone", async () => {
    await onboarding().saveFirstEggLog({ skipped: false, date: "2026-12-03", count: 4 });
    expect((saveFirstEggLogForUser.mock.calls[0]?.[1] as { date: string }).date).toBe("2026-12-03");
  });

  test("\"Create a flock before …\" is PRECONDITION_FAILED with its message", async () => {
    saveBreedGroupsForUser.mockImplementationOnce(async () => {
      throw new Error("Create a flock before adding breed groups");
    });
    const saveError = await onboarding()
      .saveBreedGroups({ groups: [group] })
      .catch((e: unknown) => e as TRPCError);
    expect(saveError).toMatchObject({ code: "PRECONDITION_FAILED", message: "Create a flock before adding breed groups" });

    completeOnboardingForUser.mockImplementationOnce(async () => {
      throw new Error("Create a flock before finishing.");
    });
    const finishError = await onboarding().finish().catch((e: unknown) => e as TRPCError);
    expect(finishError).toMatchObject({ code: "PRECONDITION_FAILED", message: "Create a flock before finishing." });
  });

  test("a user row that is gone is UNAUTHORIZED with the missing-account message", async () => {
    getOnboardingStatus.mockImplementationOnce(async () => {
      throw new Error("User not found");
    });
    const error = await onboarding().getState().catch((e: unknown) => e as TRPCError);
    expect(error).toMatchObject({ code: "UNAUTHORIZED", message: MISSING_ACCOUNT_MESSAGE });
  });

  test("a TRPCError passes through; anything else is not relabelled", async () => {
    saveFirstEggLogForUser.mockImplementationOnce(async () => {
      throw new TRPCError({ code: "NOT_FOUND" });
    });
    expect(await code(onboarding().saveFirstEggLog({ ...eggLog, breedId: "b2" }))).toBe("NOT_FOUND");

    resetOnboardingFlock.mockImplementationOnce(async () => {
      throw new Error("connection lost");
    });
    const error = await onboarding().resetFlock().catch((e: unknown) => e as TRPCError);
    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "connection lost" });
  });

  test("a tombstoned account is FORBIDDEN and the service is never called", async () => {
    for (const [name, input, service] of procedures) {
      const error = await call("clerk_dead", name, input).catch((e: unknown) => e as TRPCError);
      expect(error).toMatchObject({ code: "FORBIDDEN", message: ACCOUNT_DELETION_PENDING });
      expect(service).not.toHaveBeenCalled();
    }
  });
});

describe("signedInProcedure", () => {
  const probe = router({
    whoami: signedInProcedure.query(({ ctx }) => ctx.clerkUserId),
  });
  const select = mock(() => {
    throw new Error("signedInProcedure must not read the database");
  });
  const caller = (userId: string | null) =>
    probe.createCaller({ auth: { userId }, db: { select } } as never);

  test("no Clerk session is UNAUTHORIZED", async () => {
    expect(await code(caller(null).whoami())).toBe("UNAUTHORIZED");
  });

  test("continues with the Clerk id and never touches the database, even for a tombstoned account", async () => {
    expect(await caller("clerk_dead").whoami()).toBe("clerk_dead");
    expect(await caller("clerk_nobody").whoami()).toBe("clerk_nobody");
    expect(select).not.toHaveBeenCalled();
  });
});

describe("auth.deleteAccount", () => {
  beforeEach(() => deleteAccount.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(auth(null).deleteAccount({ confirm: "DELETE" }))).toBe("UNAUTHORIZED");
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  test("anything but the confirmation word is BAD_REQUEST, as is a blank or oversized Apple code", async () => {
    expect(await code(auth().deleteAccount({ confirm: "delete" } as never))).toBe("BAD_REQUEST");
    expect(await code(auth().deleteAccount({} as never))).toBe("BAD_REQUEST");
    expect(await code(auth().deleteAccount({ confirm: "DELETE", appleAuthorizationCode: "" }))).toBe("BAD_REQUEST");
    expect(
      await code(auth().deleteAccount({ confirm: "DELETE", appleAuthorizationCode: "x".repeat(2049) })),
    ).toBe("BAD_REQUEST");
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  test("a tombstoned account and an unknown Clerk id both reach the service with their Clerk id", async () => {
    await auth("clerk_dead").deleteAccount({ confirm: "DELETE" });
    await auth("clerk_unknown").deleteAccount({ confirm: "DELETE" });
    expect(deleteAccount.mock.calls.map((c) => c[0])).toEqual(["clerk_dead", "clerk_unknown"]);
  });

  test("the caller comes from the session, never the input; the Apple code passes through", async () => {
    await auth("clerk_u1").deleteAccount({ confirm: "DELETE", appleAuthorizationCode: "code-1", userId: "u2" } as never);
    expect(deleteAccount.mock.calls[0]).toEqual(["clerk_u1", { appleAuthorizationCode: "code-1" }]);
  });

  test("the result comes back unchanged", async () => {
    expect(await auth().deleteAccount({ confirm: "DELETE" })).toEqual({ revocation: "revoked", completion: "scheduled" });
  });
});

describe("auth.resumeAccountDeletion", () => {
  beforeEach(() => resumeAccountDeletion.mockClear());

  test("no session is UNAUTHORIZED and the service is never called", async () => {
    expect(await code(auth(null).resumeAccountDeletion())).toBe("UNAUTHORIZED");
    expect(resumeAccountDeletion).not.toHaveBeenCalled();
  });

  test("a tombstoned account reaches the service with its Clerk id; the result comes back unchanged", async () => {
    expect(await auth("clerk_dead").resumeAccountDeletion()).toEqual({ revocation: null, completion: "done" });
    expect(resumeAccountDeletion.mock.calls[0]).toEqual(["clerk_dead"]);
  });
});
