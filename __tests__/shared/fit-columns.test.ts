import { describe, expect, test } from "vitest";

import { fitColumns, trackMinWidth } from "@handijitcom/app-kit";

import { widenTrack } from "../../lib/shared/table/fit-columns";

describe("trackMinWidth", () => {
  test("should read the narrowest width of a track", () => {
    expect(trackMinWidth("120px")).toBe(120);
    expect(trackMinWidth(" 80.5px ")).toBe(80.5);
    expect(trackMinWidth("minmax(160px, 2fr)")).toBe(160);
    expect(trackMinWidth(" minmax( 40.5px,1fr)")).toBe(40.5);
    expect(trackMinWidth("1fr")).toBe(0);
    expect(trackMinWidth("auto")).toBe(0);
    expect(trackMinWidth("minmax(10em, 1fr)")).toBe(0);
    expect(trackMinWidth("")).toBe(0);
  });

  test("should read a rem track at the root font size (A03)", () => {
    expect(trackMinWidth("minmax(8rem, 1fr)")).toBe(128);
    expect(trackMinWidth("7.5rem")).toBe(120);
    expect(trackMinWidth("minmax(8rem, 1fr)", 20)).toBe(160);
  });
});

describe("widenTrack", () => {
  test("should raise a track's minimum to the width its content needs", () => {
    expect(widenTrack("104px", 140)).toBe("140px");
    expect(widenTrack("8rem", 140)).toBe("140px");
    expect(widenTrack("minmax(112px, 1fr)", 140)).toBe("minmax(140px, 1fr)");
    expect(widenTrack(" minmax( 8rem , 2fr ) ", 140)).toBe(
      "minmax(140px, 2fr)"
    );
    expect(widenTrack("1fr", 140)).toBe("minmax(140px, 1fr)");
    expect(widenTrack(" auto ", 140)).toBe("minmax(140px, auto)");
  });

  test("should answer a track already that wide as it is", () => {
    expect(widenTrack("160px", 140)).toBe("160px");
    expect(widenTrack("minmax(8rem, 1fr)", 128)).toBe("minmax(8rem, 1fr)");
    expect(widenTrack("minmax(8rem, 1fr)", 150, 20)).toBe("minmax(8rem, 1fr)");
    expect(widenTrack("1fr", 0)).toBe("1fr");
  });
});

describe("fitColumns", () => {
  const columns = [
    { id: "name", width: "minmax(200px, 2fr)" },
    { id: "code", width: "100px", drop: 2 },
    { id: "note", width: "minmax(150px, 1fr)", drop: 1 },
    { id: "total", width: "120px" },
  ];
  const ids = (kept: readonly { id: string }[]): string[] =>
    kept.map((column) => column.id);

  test("should keep every column that fits", () => {
    expect(ids(fitColumns(columns, 570))).toEqual([
      "name",
      "code",
      "note",
      "total",
    ]);
  });

  test("should drop the lowest rank first until the rest fits", () => {
    expect(ids(fitColumns(columns, 569))).toEqual(["name", "code", "total"]);
    expect(ids(fitColumns(columns, 420))).toEqual(["name", "code", "total"]);
    expect(ids(fitColumns(columns, 419))).toEqual(["name", "total"]);
  });

  test("should never drop a column without a rank", () => {
    expect(ids(fitColumns(columns, 1))).toEqual(["name", "total"]);
  });

  test("should count the reserved width", () => {
    expect(ids(fitColumns(columns, 570, 40))).toEqual([
      "name",
      "code",
      "total",
    ]);
  });

  test("should count a rem track at the root font size", () => {
    const rem = [
      { id: "name", width: "minmax(10rem, 1fr)" },
      { id: "note", width: "minmax(8rem, 1fr)", drop: 1 },
    ];
    expect(ids(fitColumns(rem, 288))).toEqual(["name", "note"]);
    expect(ids(fitColumns(rem, 287))).toEqual(["name"]);
    expect(ids(fitColumns(rem, 288, 0, 20))).toEqual(["name"]);
  });

  test("should drop nothing before the table is measured", () => {
    expect(ids(fitColumns(columns, 0))).toEqual(ids(columns));
    expect(ids(fitColumns(columns, -5))).toEqual(ids(columns));
    expect(ids(fitColumns(columns, Number.NaN))).toEqual(ids(columns));
  });

  test("should answer a copy, never the columns given", () => {
    const kept = fitColumns(columns, 1000);
    expect(kept).not.toBe(columns);
    expect(columns.length).toBe(4);
    expect(fitColumns([], 100)).toEqual([]);
  });
});
