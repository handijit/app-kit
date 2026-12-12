import { describe, expect, test } from "vitest";

import {
  checkSchedule,
  nextOccurrence,
  occurrencesBetween,
} from "../../lib/main/scheduler/schedule";

const IST = "Europe/Istanbul";
const at = (text: string): number => Date.parse(text);
const iso = (times: readonly number[]): string[] =>
  times.map((time) => new Date(time).toISOString());

describe("checkSchedule", () => {
  test("should accept the schedules that can run", () => {
    expect(checkSchedule({ kind: "every", minutes: 1 })).toBe(undefined);
    expect(
      checkSchedule({ kind: "every", minutes: Number.MAX_SAFE_INTEGER })
    ).toBe(undefined);
    expect(checkSchedule({ kind: "daily", at: "00:00" })).toBe(undefined);
    expect(checkSchedule({ kind: "daily", at: "23:59" })).toBe(undefined);
    expect(checkSchedule({ kind: "daily", at: "19:30" })).toBe(undefined);
    expect(checkSchedule({ kind: "day-change" })).toBe(undefined);
  });

  test("should throw a RangeError for minutes that are not whole from 1", () => {
    for (const minutes of [
      0,
      -1,
      -0,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      expect(() => checkSchedule({ kind: "every", minutes })).toThrow(
        RangeError
      );
    }
    expect(() => checkSchedule({ kind: "every", minutes: 0 })).toThrow(
      `A job's "every" schedule takes whole minutes from 1, received 0`
    );
  });

  test("should throw a RangeError for a time of day that is not HH:MM", () => {
    for (const time of ["", "2:30", "24:00", "12:60", "12:30:00", " 12:30"]) {
      expect(() => checkSchedule({ kind: "daily", at: time })).toThrow(
        RangeError
      );
    }
    expect(() => checkSchedule({ kind: "daily", at: "2:30" })).toThrow(
      `A job's "daily" schedule takes a time of day like "02:30", received "2:30"`
    );
  });
});

describe("occurrencesBetween", () => {
  test("should find nothing when the range is empty or reversed", () => {
    const from = at("2026-11-12T00:00:00.000Z");
    expect(
      occurrencesBetween({ kind: "every", minutes: 5 }, from, from, IST)
    ).toEqual([]);
    expect(
      occurrencesBetween({ kind: "day-change" }, from, from - 1, IST)
    ).toEqual([]);
  });

  test("should count an every schedule from `from`, `to` included", () => {
    const from = at("2026-11-12T10:00:00.000Z");
    expect(
      iso(
        occurrencesBetween(
          { kind: "every", minutes: 15 },
          from,
          at("2026-11-12T10:45:00.000Z"),
          IST
        )
      )
    ).toEqual([
      "2026-11-12T10:15:00.000Z",
      "2026-11-12T10:30:00.000Z",
      "2026-11-12T10:45:00.000Z",
    ]);
    expect(
      occurrencesBetween(
        { kind: "every", minutes: 15 },
        from,
        from + 14 * 60_000,
        IST
      )
    ).toEqual([]);
  });

  test("should count a daily time in the company's time zone", () => {
    expect(
      iso(
        occurrencesBetween(
          { kind: "daily", at: "02:30" },
          at("2026-11-11T23:00:00.000Z"),
          at("2026-11-13T23:30:00.000Z"),
          IST
        )
      )
    ).toEqual([
      "2026-11-11T23:30:00.000Z",
      "2026-11-12T23:30:00.000Z",
      "2026-11-13T23:30:00.000Z",
    ]);
  });

  test("should leave out the first day's time before `from`", () => {
    expect(
      iso(
        occurrencesBetween(
          { kind: "daily", at: "09:00" },
          at("2026-11-12T07:00:00.000Z"),
          at("2026-11-13T07:00:00.000Z"),
          IST
        )
      )
    ).toEqual(["2026-11-13T06:00:00.000Z"]);
  });

  test("should count every change of day", () => {
    expect(
      iso(
        occurrencesBetween(
          { kind: "day-change" },
          at("2026-11-11T21:00:00.000Z"),
          at("2026-11-13T21:00:00.000Z"),
          IST
        )
      )
    ).toEqual(["2026-11-12T21:00:00.000Z", "2026-11-13T21:00:00.000Z"]);
  });

  test("should count at most 1000 occurrences", () => {
    const from = at("2020-01-01T00:00:00.000Z");
    const to = at("2026-01-01T00:00:00.000Z");
    const every = occurrencesBetween(
      { kind: "every", minutes: 1 },
      from,
      to,
      IST
    );
    expect(every.length).toBe(1000);
    expect(every[999]).toBe(from + 1000 * 60_000);
    const daily = occurrencesBetween({ kind: "day-change" }, from, to, IST);
    expect(daily.length).toBe(1000);
    expect(iso([daily[0] as number])).toEqual(["2020-01-01T21:00:00.000Z"]);
  });

  test("should throw for an unknown time zone", () => {
    expect(() =>
      occurrencesBetween({ kind: "day-change" }, 0, 86_400_000, "Mars/Base")
    ).toThrow(RangeError);
  });
});

describe("nextOccurrence", () => {
  test("should answer `minutes` after for an every schedule", () => {
    expect(nextOccurrence({ kind: "every", minutes: 15 }, 1000, IST)).toBe(
      1000 + 15 * 60_000
    );
  });

  test("should answer today's time while it is still ahead", () => {
    expect(
      iso([
        nextOccurrence(
          { kind: "daily", at: "09:00" },
          at("2026-11-12T05:59:59.999Z"),
          IST
        ),
      ])
    ).toEqual(["2026-11-12T06:00:00.000Z"]);
  });

  test("should answer tomorrow's time once today's has come", () => {
    expect(
      iso([
        nextOccurrence(
          { kind: "daily", at: "09:00" },
          at("2026-11-12T06:00:00.000Z"),
          IST
        ),
      ])
    ).toEqual(["2026-11-13T06:00:00.000Z"]);
  });

  test("should answer the next change of day", () => {
    expect(
      iso([
        nextOccurrence(
          { kind: "day-change" },
          at("2026-11-12T21:00:00.000Z"),
          IST
        ),
      ])
    ).toEqual(["2026-11-13T21:00:00.000Z"]);
  });

  test("should still fire on a day the clocks skip the time", () => {
    // 02:30 does not exist in New York on 8 March 2026.
    expect(
      iso([
        nextOccurrence(
          { kind: "daily", at: "02:30" },
          at("2026-03-08T05:00:00.000Z"),
          "America/New_York"
        ),
      ])
    ).toEqual(["2026-03-08T07:30:00.000Z"]);
  });
});
