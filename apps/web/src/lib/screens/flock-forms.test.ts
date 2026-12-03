import { describe, expect, test } from "bun:test";
import type { FlockBreed } from "@flocknerd/shared";
import {
  breedFormFrom,
  breedPhotoTarget,
  breedStillListed,
  breedSubmission,
  createBreedSaveFlow,
  createUploadTracker,
  photoGate,
  createSubmitGuard,
  editYearText,
  flockFormFrom,
  flockSubmission,
  flockTypeChoices,
  imageFileError,
  imageUploadPath,
  type BreedFormState,
  type BreedSaveState,
} from "./flock-forms";

const MB5 = 5 * 1024 * 1024;

function breed(over: Partial<FlockBreed> = {}): FlockBreed {
  return {
    id: "b1",
    name: "Henrietta",
    breed: "Barred Rock",
    description: "Calm",
    count: 4,
    averageProduction: 0.7,
    imageUrl: "https://firebasestorage.googleapis.com/b",
    deleted: false,
    ...over,
  };
}

describe("imageFileError", () => {
  test("accepts png, jpeg, gif and webp up to 5 MB", () => {
    expect(imageFileError({ type: "image/png", size: 1000 })).toBeNull();
    expect(imageFileError({ type: "image/jpeg", size: MB5 })).toBeNull();
    expect(imageFileError({ type: "image/gif", size: 1 })).toBeNull();
    expect(imageFileError({ type: "image/webp", size: 1 })).toBeNull();
  });

  test("rejects other types and files over 5 MB", () => {
    expect(imageFileError({ type: "image/svg+xml", size: 1000 })).toBe("type");
    expect(imageFileError({ type: "", size: 1000 })).toBe("type");
    expect(imageFileError({ type: "image/png", size: MB5 + 1 })).toBe("size");
  });
});

describe("imageUploadPath", () => {
  test("maps the type to an extension under the user's folder", () => {
    expect(imageUploadPath("u1", "f1", { type: "image/jpeg" })).toBe("uploads/u1/f1.jpg");
    expect(imageUploadPath("u1", "f1", { type: "image/png" })).toBe("uploads/u1/f1.png");
    expect(imageUploadPath("u1", "f1", { type: "image/gif" })).toBe("uploads/u1/f1.gif");
    expect(imageUploadPath("u1", "breed-draft-d1", { type: "image/webp" })).toBe("uploads/u1/breed-draft-d1.webp");
  });
});

describe("flockTypeChoices", () => {
  test("the standard types for a known, empty or missing stored type", () => {
    const standard = flockTypeChoices(null).map((t) => t.value);
    expect(standard).toEqual(["chickens", "ducks", "quail", "other"]);
    expect(flockTypeChoices("").map((t) => t.value)).toEqual(standard);
    expect(flockTypeChoices("ducks").map((t) => t.value)).toEqual(standard);
  });
  test("an unknown stored type is an extra chip, labelled as stored", () => {
    const choices = flockTypeChoices("Backyard flock");
    expect(choices).toHaveLength(5);
    expect(choices[4]).toEqual({ value: "Backyard flock", label: "Backyard flock" });
  });
});

describe("flockFormFrom / flockSubmission", () => {
  test("a stored flock prefills; a missing type stays unset, never chickens", () => {
    expect(flockFormFrom({ name: "Coop", description: null, type: null })).toEqual({
      name: "Coop",
      description: "",
      type: "",
    });
    expect(flockFormFrom({ name: "Coop", description: "d", type: "ducks" }).type).toBe("ducks");
  });

  test("an unknown stored type is kept as is, and saved unchanged when untouched", () => {
    const form = flockFormFrom({ name: "Coop", description: null, type: "Backyard flock" });
    expect(form.type).toBe("Backyard flock");
    const sent = flockSubmission(form, { id: "f1", imageUrl: null }, null);
    expect(sent.ok && sent.input.type).toBe("Backyard flock");
  });

  test("trims, and sends an empty imageUrl when there is none", () => {
    expect(flockSubmission({ name: "  Coop  ", description: " x ", type: "ducks" }, { id: "f1", imageUrl: null }, null)).toEqual({
      ok: true,
      input: { id: "f1", name: "Coop", description: "x", type: "ducks", imageUrl: "" },
    });
  });

  test("an upload wins; otherwise the stored photo is kept", () => {
    const up = "https://firebasestorage.googleapis.com/a";
    const old = "https://firebasestorage.googleapis.com/old";
    const s = { name: "Coop", description: "", type: "chickens" };
    const a = flockSubmission(s, { id: "f1", imageUrl: null }, up);
    expect(a.ok && a.input.imageUrl).toBe(up);
    const b = flockSubmission(s, { id: "f1", imageUrl: old }, null);
    expect(b.ok && b.input.imageUrl).toBe(old);
    const c = flockSubmission(s, { id: "f1", imageUrl: old }, up);
    expect(c.ok && c.input.imageUrl).toBe(up);
  });

  test("a blank name and long fields are refused", () => {
    const f = { id: "f1", imageUrl: null };
    expect(flockSubmission({ name: "   ", description: "", type: "chickens" }, f, null)).toEqual({ ok: false, error: "name" });
    expect(flockSubmission({ name: "Coop", description: "x".repeat(256), type: "chickens" }, f, null)).toEqual({
      ok: false,
      error: "long",
    });
    expect(flockSubmission({ name: "x".repeat(256), description: "", type: "chickens" }, f, null)).toEqual({
      ok: false,
      error: "long",
    });
    expect(flockSubmission({ name: "x".repeat(255), description: "y".repeat(255), type: "chickens" }, f, null).ok).toBe(true);
  });
});

describe("breedFormFrom / editYearText / breedSubmission", () => {
  const NEW: BreedFormState = {
    name: "",
    breed: " Barred Rock ",
    description: "",
    countText: "5",
    yearText: "256",
    yearEdited: true,
  };

  test("a new breed starts empty", () => {
    expect(breedFormFrom()).toEqual({
      name: "",
      breed: "",
      description: "",
      countText: "",
      yearText: "",
      yearEdited: false,
    });
  });

  test("an existing breed prefills eggs per year", () => {
    expect(breedFormFrom(breed())).toEqual({
      name: "Henrietta",
      breed: "Barred Rock",
      description: "Calm",
      countText: "4",
      yearText: "256",
      yearEdited: false,
    });
  });

  test("a new breed creates without an imageUrl key", () => {
    const r = breedSubmission(NEW, null, "f1", null);
    expect(r).toEqual({
      ok: true,
      input: { name: "", breed: "Barred Rock", description: "", count: 5, averageProduction: 256 / 365, flockId: "f1" },
    });
    expect(r.ok && "imageUrl" in r.input).toBe(false);
  });

  test("a new breed with an upload sends it", () => {
    const r = breedSubmission(NEW, null, "f1", "https://firebasestorage.googleapis.com/u");
    expect(r.ok && (r.input as { imageUrl?: string }).imageUrl).toBe("https://firebasestorage.googleapis.com/u");
  });

  test("a new breed parses its field even when untouched", () => {
    const r = breedSubmission({ ...NEW, yearText: "250–300", yearEdited: false }, null, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(275 / 365);
  });

  test("an edit with the name cleared sends null and keeps the stored photo", () => {
    const b = breed();
    const r = breedSubmission({ ...breedFormFrom(b), name: "  " }, b, "f1", null);
    expect(r.ok && r.input).toEqual({
      id: "b1",
      name: null,
      breed: "Barred Rock",
      description: "Calm",
      count: 4,
      averageProduction: 0.7,
      imageUrl: "https://firebasestorage.googleapis.com/b",
      flockId: "f1",
    });
  });

  test("an edit with an upload sends the uploaded URL", () => {
    const b = breed();
    const r = breedSubmission(breedFormFrom(b), b, "f1", "https://firebasestorage.googleapis.com/new");
    expect(r.ok && (r.input as { imageUrl: string }).imageUrl).toBe("https://firebasestorage.googleapis.com/new");
  });

  test("hens must be a whole number of up to three digits", () => {
    for (const countText of ["", "-1", "2.5", "1000", "abc"]) {
      expect(breedSubmission({ ...NEW, countText }, null, "f1", null)).toEqual({ ok: false, error: "count" });
    }
    const r = breedSubmission({ ...NEW, countText: "0" }, null, "f1", null);
    expect(r.ok && r.input.count).toBe(0);
  });

  test("bad eggs per year is a rate error", () => {
    for (const yearText of ["", "abc", "400", "300–250"]) {
      expect(breedSubmission({ ...NEW, yearText }, null, "f1", null)).toEqual({ ok: false, error: "rate" });
    }
  });

  test("an untouched field keeps the stored rate exactly", () => {
    for (const [rate, shown] of [
      [0.7, "256"],
      [0.55, "201"],
      [5, "1825"],
    ] as const) {
      const b = breed({ averageProduction: rate });
      const form = breedFormFrom(b);
      expect(form.yearText).toBe(shown);
      const r = breedSubmission(form, b, "f1", null);
      expect(r.ok && r.input.averageProduction).toBe(rate);
    }
  });

  test("adding only spaces does not count as an edit", () => {
    const b = breed();
    const form = editYearText(breedFormFrom(b), "256 ", "256");
    expect(form.yearText).toBe("256 ");
    expect(form.yearEdited).toBe(false);
    const r = breedSubmission(form, b, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(0.7);
  });

  test("a changed value is parsed", () => {
    const b = breed();
    const r = breedSubmission(editYearText(breedFormFrom(b), "260", "256"), b, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(260 / 365);
  });

  test("deleting and retyping the same value counts as edited (sticky)", () => {
    const b = breed();
    const cleared = editYearText(breedFormFrom(b), "", "256");
    expect(cleared.yearEdited).toBe(true);
    const back = editYearText(cleared, "256", "256");
    expect(back.yearEdited).toBe(true);
    const r = breedSubmission(back, b, "f1", null);
    expect(r.ok && r.input.averageProduction).toBe(256 / 365);
  });

  test("a legacy over-range rate is kept untouched but refused once retyped", () => {
    const b = breed({ averageProduction: 5 });
    const form = breedFormFrom(b);
    const kept = breedSubmission(form, b, "f1", null);
    expect(kept.ok && kept.input.averageProduction).toBe(5);
    const retyped = editYearText(editYearText(form, "", "1825"), "1825", "1825");
    expect(breedSubmission(retyped, b, "f1", null)).toEqual({ ok: false, error: "rate" });
  });

  test("the breed is required", () => {
    expect(breedSubmission({ ...NEW, breed: "" }, null, "f1", null)).toEqual({ ok: false, error: "breed" });
    expect(breedSubmission({ ...NEW, breed: "   " }, null, "f1", null)).toEqual({ ok: false, error: "breed" });
  });

  test("text fields over 255 characters are refused", () => {
    expect(breedSubmission({ ...NEW, name: "x".repeat(256) }, null, "f1", null)).toEqual({ ok: false, error: "long" });
    expect(breedSubmission({ ...NEW, breed: "x".repeat(256) }, null, "f1", null)).toEqual({ ok: false, error: "long" });
    expect(breedSubmission({ ...NEW, description: "x".repeat(256) }, null, "f1", null)).toEqual({
      ok: false,
      error: "long",
    });
  });
});

describe("breedPhotoTarget", () => {
  test("an existing breed uses its id, a new one the draft id", () => {
    expect(breedPhotoTarget(null, "d1")).toBe("breed-draft-d1");
    expect(breedPhotoTarget({ id: "b1" }, "d1")).toBe("b1");
  });
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("createSubmitGuard", () => {
  test("one run at a time; frees after a rejection", async () => {
    const guard = createSubmitGuard();
    const d = deferred<string>();
    let calls = 0;
    const fn = () => {
      calls += 1;
      return d.promise;
    };
    expect(guard.busy()).toBe(false);
    const first = guard.run(fn);
    expect(guard.busy()).toBe(true);
    expect(await guard.run(fn)).toBeUndefined();
    expect(await guard.run(fn)).toBeUndefined();
    expect(calls).toBe(1);
    d.reject(new Error("x"));
    await expect(first).rejects.toThrow("x");
    expect(guard.busy()).toBe(false);
    expect(await guard.run(async () => "ok")).toBe("ok");
    expect(guard.busy()).toBe(false);
  });

  test("resolves with the run's value", async () => {
    const guard = createSubmitGuard();
    expect(await guard.run(async () => 3)).toBe(3);
  });
});

describe("breedStillListed", () => {
  test("only a live row counts", () => {
    expect(breedStillListed("b", [{ id: "b", deleted: true }])).toBe(false);
    expect(breedStillListed("b", [{ id: "b", deleted: false }])).toBe(true);
    expect(breedStillListed("b", [])).toBe(false);
  });
});

describe("createBreedSaveFlow", () => {
  function setup(opts: {
    breedId: string | null;
    send?: () => Promise<unknown>;
    verify?: () => Promise<{ id: string; deleted: boolean }[]>;
  }) {
    const states: BreedSaveState["kind"][] = [];
    const calls = { send: 0, verify: 0 };
    const flow = createBreedSaveFlow({
      breedId: opts.breedId,
      send: () => {
        calls.send += 1;
        return opts.send ? opts.send() : Promise.resolve();
      },
      verify: () => {
        calls.verify += 1;
        return opts.verify ? opts.verify() : Promise.resolve([]);
      },
      onChange: (s) => states.push(s.kind),
    });
    return { flow, states, calls };
  }

  test("an edit still listed: saving, verifying, saved", async () => {
    const { flow, states, calls } = setup({ breedId: "b", verify: async () => [{ id: "b", deleted: false }] });
    await flow.save();
    expect(states).toEqual(["saving", "verifying", "saved"]);
    expect(calls).toEqual({ send: 1, verify: 1 });
  });

  test("an edit no longer listed: goneElsewhere", async () => {
    const { flow, states } = setup({ breedId: "b", verify: async () => [] });
    await flow.save();
    expect(states).toEqual(["saving", "verifying", "goneElsewhere"]);
  });

  test("a failed check never re-sends; Check again only reads", async () => {
    let fail = true;
    const { flow, states, calls } = setup({
      breedId: "b",
      verify: async () => {
        if (fail) throw new Error("offline");
        return [{ id: "b", deleted: false }];
      },
    });
    await flow.save();
    expect(states).toEqual(["saving", "verifying", "verifyFailed"]);
    expect(calls).toEqual({ send: 1, verify: 1 });

    await flow.save();
    expect(calls).toEqual({ send: 1, verify: 1 });
    expect(states).toEqual(["saving", "verifying", "verifyFailed"]);

    fail = false;
    await flow.retryVerify();
    expect(calls).toEqual({ send: 1, verify: 2 });
    expect(states).toEqual(["saving", "verifying", "verifyFailed", "verifying", "saved"]);
  });

  test("a failed send can be saved again", async () => {
    let fail = true;
    const { flow, states, calls } = setup({
      breedId: "b",
      send: async () => {
        if (fail) throw new Error("x");
      },
      verify: async () => [{ id: "b", deleted: false }],
    });
    await flow.save();
    expect(states).toEqual(["saving", "failed"]);
    await flow.retryVerify();
    expect(calls.verify).toBe(0);
    fail = false;
    await flow.save();
    expect(calls.send).toBe(2);
    expect(states).toEqual(["saving", "failed", "saving", "verifying", "saved"]);
  });

  test("an add goes straight to saved without a check", async () => {
    const { flow, states, calls } = setup({ breedId: null });
    await flow.save();
    expect(states).toEqual(["saving", "saved"]);
    expect(calls).toEqual({ send: 1, verify: 0 });
  });

  test("a second save while saving does nothing", async () => {
    const d = deferred<void>();
    const { flow, calls } = setup({ breedId: null, send: () => d.promise });
    const first = flow.save();
    await flow.save();
    expect(calls.send).toBe(1);
    d.resolve();
    await first;
    await flow.save();
    expect(calls.send).toBe(1);
  });
});

describe("createUploadTracker", () => {
  test("no upload running settles ok at once", async () => {
    expect(await createUploadTracker().settled()).toBe("ok");
  });

  test("a wait reports the upload's success", async () => {
    const t = createUploadTracker();
    t.start();
    const wait = t.settled();
    t.uploaded();
    t.end();
    expect(await wait).toBe("ok");
  });

  test("a wait reports a failed upload, and the next one starts clean", async () => {
    const t = createUploadTracker();
    t.start();
    const wait = t.settled();
    t.end();
    expect(await wait).toBe("failed");
    t.start();
    const again = t.settled();
    t.uploaded();
    t.end();
    expect(await again).toBe("ok");
  });

  test("a failed upload stays failed after it ends, for every wait", async () => {
    const t = createUploadTracker();
    t.start();
    t.end();
    expect(await t.settled()).toBe("failed");
    expect(await t.settled()).toBe("failed");
  });

  test("discarding a failed upload settles ok", async () => {
    const t = createUploadTracker();
    t.start();
    t.end();
    t.discard();
    expect(await t.settled()).toBe("ok");
  });

  test("a successful replacement upload clears the failure", async () => {
    const t = createUploadTracker();
    t.start();
    t.end();
    t.start();
    t.uploaded();
    t.end();
    expect(await t.settled()).toBe("ok");
  });

  test("discard does nothing while an upload runs", async () => {
    const t = createUploadTracker();
    t.start();
    t.discard();
    const wait = t.settled();
    t.end();
    expect(await wait).toBe("failed");
  });
});

describe("photoGate", () => {
  test("refuses Save while the upload is failed and sends exactly once after discard", async () => {
    const t = createUploadTracker();
    let sent = 0;
    let refused = 0;
    const save = async () => {
      if (await photoGate(t.settled, () => refused++)) sent++;
    };
    t.start();
    t.end();
    await save();
    await save();
    expect(sent).toBe(0);
    expect(refused).toBe(2);
    t.discard();
    await save();
    expect(sent).toBe(1);
    expect(refused).toBe(2);
  });

  test("passes at once when no upload ran", async () => {
    let refused = 0;
    expect(await photoGate(createUploadTracker().settled, () => refused++)).toBe(true);
    expect(refused).toBe(0);
  });
});
