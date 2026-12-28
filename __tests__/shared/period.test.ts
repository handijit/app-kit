import { describe, expect, test } from "vitest";

import {
  EVERY_DAY,
  PERIOD_CHOICES,
  periodChoiceOf,
  periodFileDetail,
  periodOf,
  periodText,
} from "../../lib/index";

const TODAY = "2026-12-28";

describe("the periods offered by name", () => {
  test.each([
    ["today", "2026-12-28", "2026-12-28"],
    ["month", "2026-12-01", "2026-12-28"],
    ["lastMonth", "2026-11-01", "2026-11-30"],
    ["year", "2026-01-01", "2026-12-28"],
    ["lastYear", "2025-01-01", "2025-12-31"],
    ["all", null, null],
  ] as const)(
    "%s is %s to %s, and is known by its days",
    (choice, from, to) => {
      expect(periodOf(choice, TODAY)).toEqual({ from, to });
      expect(periodChoiceOf({ from, to }, TODAY)).toBe(choice);
    }
  );

  test("last month crosses the year and knows a leap February", () => {
    expect(periodOf("lastMonth", "2027-01-05")).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(periodOf("lastMonth", "2028-03-31")).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
  });

  test("days of the user's own are custom; on the first of a month today comes first", () => {
    expect(
      periodChoiceOf({ from: "2026-12-02", to: "2026-12-28" }, TODAY)
    ).toBe("custom");
    expect(periodChoiceOf({ from: "2026-12-01", to: null }, TODAY)).toBe(
      "custom"
    );
    expect(periodChoiceOf(periodOf("month", "2026-12-01"), "2026-12-01")).toBe(
      "today"
    );
  });

  test("the choices handed out cannot change every day itself", () => {
    const days = periodOf("all", TODAY);
    days.from = "2026-01-01";
    expect(EVERY_DAY).toEqual({ from: null, to: null });
    expect(PERIOD_CHOICES).toHaveLength(6);
  });
});

describe("a period on paper and in a file's name", () => {
  test.each([
    [
      "2026-01-01",
      "2026-12-28",
      "01.01.2026 – 28.12.2026",
      "2026-01-01-2026-12-28",
    ],
    ["2026-12-05", "2026-12-05", "05.12.2026", "2026-12-05"],
    ["2026-01-01", null, "01.01.2026 ve sonrası", "2026-01-01-2026-12-28"],
    [TODAY, null, "28.12.2026 ve sonrası", "2026-12-28"],
    [null, "2026-06-30", "30.06.2026 ve öncesi", "2026-06-30"],
    [null, null, "Tüm tarihler", "2026-12-28"],
  ])("%s to %s: %s, %s", (from, to, text, detail) => {
    expect(periodText({ from, to })).toBe(text);
    expect(periodFileDetail({ from, to }, TODAY)).toBe(detail);
  });
});
