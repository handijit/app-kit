import { describe, expect, test } from "vitest";

import { fillText, mergeTexts } from "@handijitcom/app-kit";

const DEFAULTS = {
  title: "Cari",
  list: {
    empty: "Kayıt yok",
    rows: (count: number) => `${String(count)} kayıt`,
  },
  columns: ["Ad", "Bakiye"],
  deep: { a: { b: "B", c: "C" } },
};

describe("mergeTexts", () => {
  test("should answer the defaults themselves without overrides", () => {
    expect(mergeTexts(DEFAULTS)).toBe(DEFAULTS);
    expect(mergeTexts(DEFAULTS, undefined)).toBe(DEFAULTS);
  });

  test("should replace only the texts a group names, at any depth", () => {
    const merged = mergeTexts(DEFAULTS, {
      title: "Customer",
      deep: { a: { c: "see" } },
    });
    expect(merged.title).toBe("Customer");
    expect(merged.list).toBe(DEFAULTS.list);
    expect(merged.deep).toEqual({ a: { b: "B", c: "see" } });
    expect(DEFAULTS.deep.a.c).toBe("C");
  });

  test("should replace functions and lists whole", () => {
    const rows = (count: number): string => `${String(count)} rows`;
    const merged = mergeTexts(DEFAULTS, {
      list: { rows },
      columns: ["Name"],
    });
    expect(merged.list.rows).toBe(rows);
    expect(merged.list.empty).toBe("Kayıt yok");
    expect(merged.columns).toEqual(["Name"]);
  });

  test("should ignore unknown keys and undefined values", () => {
    const merged = mergeTexts(DEFAULTS, {
      title: undefined,
      misspelt: "x",
      toString: "y",
    } as never);
    expect(merged).toEqual(DEFAULTS);
    expect(Object.hasOwn(merged, "misspelt")).toBe(false);
  });

  test("should not merge a group over a text, or a list over a group", () => {
    const merged = mergeTexts(
      { a: "text", b: { c: "C" }, d: { e: "E" } } as Record<string, unknown>,
      { a: { x: "X" }, b: ["list"], d: new Date(0) }
    );
    expect(merged.a).toEqual({ x: "X" });
    expect(merged.b).toEqual(["list"]);
    expect(merged.d).toEqual(new Date(0));
  });

  test("should merge groups made without a prototype", () => {
    const base = Object.assign(Object.create(null) as object, {
      group: Object.assign(Object.create(null) as object, { a: "A", b: "B" }),
    }) as { group: { a: string; b: string } };
    const merged = mergeTexts(base, { group: { b: "bee" } });
    expect({ ...merged.group }).toEqual({ a: "A", b: "bee" });
  });

  test("should replace a group's null with the override", () => {
    const merged = mergeTexts({ a: null } as { a: { x: string } | null }, {
      a: { x: "X" },
    });
    expect(merged.a).toEqual({ x: "X" });
  });
});

describe("fillText", () => {
  test("should fill named placeholders", () => {
    expect(fillText("{count} kayıt", { count: 3 })).toBe("3 kayıt");
    expect(fillText("{a}/{b}/{a}", { a: "x", b: 0 })).toBe("x/0/x");
  });

  test("should leave a placeholder without a value as written", () => {
    expect(fillText("{count} kayıt {other}", { count: 1 })).toBe(
      "1 kayıt {other}"
    );
    expect(fillText("{toString}", {})).toBe("{toString}");
    expect(fillText("", { a: 1 })).toBe("");
    expect(fillText("{ x }", { x: 1 })).toBe("{ x }");
  });
});
