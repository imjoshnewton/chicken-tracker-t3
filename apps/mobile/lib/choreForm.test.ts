import { describe, expect, it } from "bun:test";

import { CHORE_FIELD_MESSAGES, dueDayLabel, dueTimeLabel, fromPicked, pickerValue } from "./choreForm";

const today = "2026-12-03";

describe("dueDayLabel", () => {
  it("names today and tomorrow", () => {
    expect(dueDayLabel("2026-12-03", today)).toBe("Today");
    expect(dueDayLabel("2026-12-04", today)).toBe("Tomorrow");
  });

  it("spells out any other day", () => {
    expect(dueDayLabel("2026-12-10", today)).toBe("Thu, Dec 10");
    expect(dueDayLabel("2026-12-02", today)).toBe("Wed, Dec 2");
  });

  it("knows tomorrow across a month and year end", () => {
    expect(dueDayLabel("2027-01-01", "2026-12-31")).toBe("Tomorrow");
  });
});

describe("dueTimeLabel", () => {
  it("formats 24-hour times on a 12-hour clock", () => {
    expect(dueTimeLabel("07:00")).toBe("7:00 AM");
    expect(dueTimeLabel("17:30")).toBe("5:30 PM");
    expect(dueTimeLabel("00:05")).toBe("12:05 AM");
    expect(dueTimeLabel("12:00")).toBe("12:00 PM");
  });
});

describe("pickerValue / fromPicked", () => {
  it("is the local day and time", () => {
    const d = pickerValue("2026-12-04", "17:30");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 4, 17, 30]);
    expect(fromPicked(d)).toEqual({ day: "2026-12-04", time: "17:30" });
  });

  const dstDays = ["2026-03-08", "2026-11-01", "2026-04-05", "2026-09-27"];
  for (const day of dstDays) {
    it(`round-trips 07:00 on ${day}`, () => {
      expect(fromPicked(pickerValue(day, "07:00"))).toEqual({ day, time: "07:00" });
    });
  }

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const springForward: Record<string, string> = {
    "America/Los_Angeles": "2026-03-08",
    "Pacific/Auckland": "2026-09-27",
  };
  const skipped = springForward[zone];
  it.if(Boolean(skipped))(`moves a skipped 02:30 forward an hour on the spring-forward day (${zone})`, () => {
    expect(fromPicked(pickerValue(skipped!, "02:30"))).toEqual({ day: skipped, time: "03:30" });
  });
});

describe("CHORE_FIELD_MESSAGES", () => {
  it("matches the web's messages", () => {
    expect(CHORE_FIELD_MESSAGES).toEqual({
      title: "Give the chore a name.",
      due: "Pick a due date and time.",
      note: "Keep the note under 255 characters.",
    });
  });
});
