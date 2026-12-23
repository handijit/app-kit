import { describe, expect, test } from "vitest";

import {
  calendarDays,
  eventPlaceKey,
  overlappingEvents,
  overlappingPlaces,
  rangeStart,
  rangeTitle,
  SHORT_DAY_NAMES,
  shiftRange,
} from "@handijitcom/app-kit";

describe("rangeStart", () => {
  test("should start a day view on the day itself", () => {
    expect(rangeStart("day", "2026-11-12")).toBe("2026-11-12");
  });

  test("should start a week view on its Monday", () => {
    expect(rangeStart("week", "2026-11-12")).toBe("2026-11-09");
    expect(rangeStart("week", "2026-11-09")).toBe("2026-11-09");
    expect(rangeStart("week", "2026-11-15")).toBe("2026-11-09");
  });

  test("should start a month view on the Monday of its first week", () => {
    expect(rangeStart("month", "2026-11-12")).toBe("2026-10-26");
    // June 2026 starts on a Monday.
    expect(rangeStart("month", "2026-06-30")).toBe("2026-06-01");
  });
});

describe("calendarDays", () => {
  test("should draw one day for a day view", () => {
    expect(calendarDays("day", "2026-11-12", "2026-11-12")).toEqual([
      {
        date: "2026-11-12",
        label: "Perşembe 12 Kasım",
        shortLabel: "Per 12",
        isToday: true,
        isOff: false,
        isOutside: false,
      },
    ]);
  });

  test("should draw the week from Monday, weekends off by default", () => {
    const days = calendarDays("week", "2026-11-12", "2026-11-10");
    expect(days.map((day) => day.date)).toEqual([
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
    ]);
    expect(days.map((day) => day.shortLabel)).toEqual([
      "Pzt 9",
      "Sal 10",
      "Çar 11",
      "Per 12",
      "Cum 13",
      "Cmt 14",
      "Paz 15",
    ]);
    expect(days.map((day) => day.isOff)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(days.map((day) => day.isToday)).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(days.every((day) => !day.isOutside)).toBe(true);
    expect(days[6]?.label).toBe("Pazar 15 Kasım");
  });

  test("should draw a month in six whole weeks, marking the days outside it", () => {
    const days = calendarDays("month", "2026-11-12", "2026-11-12");
    expect(days.length).toBe(42);
    expect(days[0]?.date).toBe("2026-10-26");
    expect(days[41]?.date).toBe("2026-12-06");
    expect(days[0]?.shortLabel).toBe("26");
    expect(days[0]?.isOutside).toBe(true);
    expect(days[6]?.isOutside).toBe(false);
    expect(days[6]?.date).toBe("2026-11-01");
    expect(days[35]?.isOutside).toBe(false);
    expect(days[36]?.isOutside).toBe(true);
    expect(days.filter((day) => day.isToday).map((day) => day.date)).toEqual([
      "2026-11-12",
    ]);
  });

  test("should take the program's own days off", () => {
    const holidays = new Set(["2026-10-29"]);
    const days = calendarDays("week", "2026-10-29", "2026-10-29", (date) =>
      holidays.has(date)
    );
    expect(days.filter((day) => day.isOff).map((day) => day.date)).toEqual([
      "2026-10-29",
    ]);
  });

  test("should cross a year in a week", () => {
    const days = calendarDays("week", "2026-12-31", "2027-01-01");
    expect(days[0]?.date).toBe("2026-12-28");
    expect(days[6]?.date).toBe("2027-01-03");
    expect(days[4]?.label).toBe("Cuma 1 Ocak");
    expect(days[4]?.isToday).toBe(true);
  });

  test("should name the weekdays the Turkish short way", () => {
    expect(SHORT_DAY_NAMES).toEqual([
      "Pzt",
      "Sal",
      "Çar",
      "Per",
      "Cum",
      "Cmt",
      "Paz",
    ]);
  });
});

describe("shiftRange", () => {
  test("should move a day view by days", () => {
    expect(shiftRange("day", "2026-11-12", 1)).toBe("2026-11-13");
    expect(shiftRange("day", "2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftRange("day", "2026-11-12", 0)).toBe("2026-11-12");
  });

  test("should move a week view by weeks", () => {
    expect(shiftRange("week", "2026-11-12", 1)).toBe("2026-11-19");
    expect(shiftRange("week", "2026-01-02", -1)).toBe("2025-12-26");
  });

  test("should move a month view to the first of the month", () => {
    expect(shiftRange("month", "2026-11-12", 1)).toBe("2026-12-01");
    expect(shiftRange("month", "2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftRange("month", "2026-01-31", -1)).toBe("2025-12-01");
    expect(shiftRange("month", "2026-11-12", -13)).toBe("2025-10-01");
    expect(shiftRange("month", "2026-11-12", 0)).toBe("2026-11-01");
  });
});

describe("rangeTitle", () => {
  test("should title a day and a month", () => {
    expect(rangeTitle("day", "2026-11-02")).toBe("2 Kasım 2026");
    expect(rangeTitle("month", "2026-11-12")).toBe("Kasım 2026");
  });

  test("should title a week within one month", () => {
    expect(rangeTitle("week", "2026-11-12")).toBe("9–15 Kasım 2026");
  });

  test("should title a week across two months", () => {
    expect(rangeTitle("week", "2026-11-30")).toBe("30 Kasım – 6 Aralık 2026");
  });

  test("should title a week across two years with both", () => {
    expect(rangeTitle("week", "2026-12-31")).toBe(
      "28 Aralık 2026 – 3 Ocak 2027"
    );
  });
});

describe("overlappingEvents", () => {
  test("should find the events of one resource that overlap", () => {
    expect(
      overlappingEvents([
        {
          id: "a",
          start: "2026-11-12T09:00",
          end: "2026-11-12T10:00",
          resourceId: "r1",
        },
        {
          id: "b",
          start: "2026-11-12T09:30",
          end: "2026-11-12T11:00",
          resourceId: "r1",
        },
        {
          id: "c",
          start: "2026-11-12T09:30",
          end: "2026-11-12T11:00",
          resourceId: "r2",
        },
      ])
    ).toEqual(new Set(["a", "b"]));
  });

  test("should not count events that only touch", () => {
    expect(
      overlappingEvents([
        { id: "a", start: "2026-11-12T09:00", end: "2026-11-12T10:00" },
        { id: "b", start: "2026-11-12T10:00", end: "2026-11-12T11:00" },
      ])
    ).toEqual(new Set());
  });

  test("should treat events without a resource as one resource", () => {
    expect(
      overlappingEvents([
        { id: "late", start: "2026-11-12T09:30", end: "2026-11-12T10:30" },
        { id: "early", start: "2026-11-12T09:00", end: "2026-11-12T12:00" },
        { id: "later", start: "2026-11-12T11:00", end: "2026-11-12T11:30" },
      ])
    ).toEqual(new Set(["early", "late", "later"]));
  });

  test("should give cancelled events no time", () => {
    expect(
      overlappingEvents([
        { id: "a", start: "2026-11-12T09:00", end: "2026-11-12T10:00" },
        {
          id: "b",
          start: "2026-11-12T09:00",
          end: "2026-11-12T10:00",
          isCancelled: true,
        },
        {
          id: "c",
          start: "2026-11-12T09:00",
          end: "2026-11-12T10:00",
          isCancelled: false,
          resourceId: "x",
        },
      ])
    ).toEqual(new Set());
  });

  test("should answer an empty set for no events", () => {
    expect(overlappingEvents([])).toEqual(new Set());
  });
});

describe("a timeline's ranges (7.2)", () => {
  test("should draw two weeks from Monday", () => {
    const days = calendarDays("twoWeeks", "2026-11-12", "2026-11-12");
    expect(days).toHaveLength(14);
    expect(days[0]).toMatchObject({ date: "2026-11-09", shortLabel: "Pzt 9" });
    expect(days[13]?.date).toBe("2026-11-22");
    expect(rangeTitle("twoWeeks", "2026-11-12")).toBe("9–22 Kasım 2026");
    expect(rangeTitle("twoWeeks", "2026-12-24")).toBe(
      "21 Aralık 2026 – 3 Ocak 2027"
    );
    expect(shiftRange("twoWeeks", "2026-11-12", 1)).toBe("2026-11-26");
    expect(shiftRange("twoWeeks", "2026-11-12", -1)).toBe("2026-10-29");
  });

  test.each([
    ["2026-11-12", 30],
    ["2026-12-31", 31],
    ["2028-02-10", 29],
  ])("should draw only the days of the month of %s", (anchor, count) => {
    const days = calendarDays("month", anchor, anchor, undefined, "timeline");
    expect(days).toHaveLength(count);
    expect(days[0]?.date).toBe(`${anchor.slice(0, 8)}01`);
    expect(days.some((day) => day.isOutside)).toBe(false);
    expect(days[0]?.shortLabel).toBe("1");
  });
});

describe("overlappingPlaces", () => {
  const event = (id: string, resourceId: string, more: object = {}) => ({
    id,
    resourceId,
    start: "2026-11-12T09:00",
    end: "2026-11-12T10:00",
    ...more,
  });

  test("should mark only the resource an event is booked twice on", () => {
    const events = [event("a", "ali"), event("a", "oda"), event("b", "ali")];
    expect(overlappingPlaces(events)).toEqual(
      new Set([
        eventPlaceKey({ id: "a", resourceId: "ali" }),
        eventPlaceKey({ id: "b", resourceId: "ali" }),
      ])
    );
    expect(overlappingEvents(events)).toEqual(new Set(["a", "b"]));
  });

  test("should give a background stretch no overlap", () => {
    expect(
      overlappingEvents([
        event("a", "ali"),
        event("wait", "ali", { isBackground: true }),
      ])
    ).toEqual(new Set());
  });

  test("should tell a place without a resource from one with", () => {
    expect(eventPlaceKey({ id: "a" })).not.toBe(
      eventPlaceKey({ id: "a", resourceId: "" })
    );
  });
});
