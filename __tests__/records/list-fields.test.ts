import type { FieldDef } from "@handijitcom/engine-kit";
import { describe, expect, test } from "vitest";

import type { AnyRecordDefinition } from "../../lib/records";
import {
  displayValue,
  fieldProblem,
  RECORD_TEXTS,
  valuesToSave,
} from "../../lib/records";
import {
  emptyRow,
  fromWallInput,
  initialValues,
  isEmpty,
  rowsProblems,
  sameValues,
  valuesOf,
} from "../../lib/records/fields/values";
import type { RowsField } from "../../lib/records/fields/values";
import { shownRefs } from "../../lib/records/list/use-ref-labels";

const V = RECORD_TEXTS.validation;
const label = (text: string | { term: string }): string =>
  typeof text === "string" ? text : `[${text.term}]`;

const TAGS: FieldDef = {
  kind: "ref-list",
  label: "Etiketler",
  record: "tag",
  display: "name",
};

const STAGES = {
  kind: "rows",
  label: "Aşamalar",
  maxRows: 2,
  columns: {
    stage: {
      kind: "choice",
      label: "Aşama",
      required: true,
      options: [
        { value: "kabul", label: "Kabul" },
        { value: "onarim", label: { term: "stage.repair" } },
      ],
    },
    share: { kind: "number", scale: "pct2", label: "Pay", max: 10000 },
    days: { kind: "integer", label: { term: "days" } },
    paid: { kind: "boolean", label: "Ödendi" },
    day: { kind: "date", label: "Gün" },
    at: { kind: "time-of-day", label: "Saat" },
    note: { kind: "text", label: "Not", maxLength: 5 },
  },
} as const satisfies FieldDef;

const DEFINITION = {
  fields: {
    tags: TAGS,
    stages: STAGES,
    name: { kind: "text", label: "Ad" },
    locked: { kind: "rows", label: "Kilit", readOnly: true, columns: {} },
  },
} as unknown as AnyRecordDefinition;

const show = (field: FieldDef, value: unknown, display?: unknown): string =>
  displayValue(field, value, RECORD_TEXTS.values, label, display);

describe("ref-list and rows values", () => {
  test("should show a ref-list as its names, else its ids, and none as empty", () => {
    expect(show(TAGS, [])).toBe("–");
    expect(show(TAGS, ["t1", "t2"], "Acil, Garanti")).toBe("Acil, Garanti");
    expect(show(TAGS, ["t1", "t2"], "")).toBe("t1, t2");
    expect(show(TAGS, "t1")).toBe("");
  });

  test("should show rows in engine-kit's text form", () => {
    const rows = [
      {
        stage: "kabul",
        share: 2000,
        days: 3,
        paid: true,
        day: "2026-12-13",
        at: "09:30",
        note: "a",
      },
      { stage: "onarim", share: 1250, days: null, paid: false, note: "" },
      { stage: "iptal" },
      null,
    ];
    expect(show(STAGES, rows)).toBe(
      "Kabul | 20 | 3 | Evet | 13.12.2026 | 09:30 | a; [stage.repair] | 12,5; iptal; "
    );
    expect(show(STAGES, [])).toBe("–");
    expect(show(STAGES, "[bozuk]")).toBe("[bozuk]");
  });

  test("should check rows: the count, then each cell with its row and column", () => {
    const resolve = label;
    expect(fieldProblem(STAGES, "Aşamalar", [], V)).toBeNull();
    expect(fieldProblem({ ...STAGES, required: true }, "Aşamalar", [], V)).toBe(
      V.required("Aşamalar")
    );
    expect(fieldProblem(STAGES, "Aşamalar", [{}, {}, {}], V, resolve)).toBe(
      V.rowsTooMany("Aşamalar", 2)
    );
    const unbounded = Object.fromEntries(
      Object.entries(STAGES).filter(([key]) => key !== "maxRows")
    ) as unknown as FieldDef;
    expect(
      fieldProblem(
        unbounded,
        "Aşamalar",
        Array(101).fill({ stage: "kabul" }),
        V
      )
    ).toBe(V.rowsTooMany("Aşamalar", 100));
    expect(
      fieldProblem(STAGES, "Aşamalar", [{ stage: "kabul", share: 1 }], V)
    ).toBeNull();
    expect(
      fieldProblem(
        STAGES,
        "Aşamalar",
        [{ stage: "kabul" }, { share: 20000, days: -1 }],
        V,
        resolve
      )
    ).toBe(V.rowsCell(2, V.required("Aşama")));
    // Without a resolver a term's key names the column.
    expect(
      rowsProblems(STAGES, [null, { stage: "kabul", days: -1 }], V)
    ).toEqual([
      { row: 0, column: "stage", message: V.rowsCell(1, V.required("Aşama")) },
      {
        row: 1,
        column: "days",
        message: V.rowsCell(2, V.tooSmall("days", "0")),
      },
    ]);
    expect(rowsProblems(STAGES as RowsField, "x", V)).toEqual([]);
    expect(fieldProblem(TAGS, "Etiketler", ["t1"], V)).toBeNull();
    expect(fieldProblem({ ...TAGS, required: true }, "Etiketler", [], V)).toBe(
      V.required("Etiketler")
    );
  });

  test("should open, compare and save list fields", () => {
    expect(isEmpty([])).toBe(true);
    expect(isEmpty(["t1"])).toBe(false);
    expect(initialValues(DEFINITION)).toEqual({
      tags: [],
      stages: [],
      name: null,
      locked: [],
    });
    expect(
      valuesOf(DEFINITION, { tags: null, stages: [{ stage: "kabul" }] })
    ).toEqual({
      tags: [],
      stages: [{ stage: "kabul" }],
      name: null,
      locked: [],
    });
    expect(sameValues({ tags: ["t1"] }, { tags: ["t1"] })).toBe(true);
    expect(sameValues({ tags: ["t1"] }, { tags: ["t2"] })).toBe(false);
    expect(sameValues({ tags: ["t1"] }, { tags: null })).toBe(false);
    expect(sameValues({ tags: null }, { tags: ["t1"] })).toBe(false);
    expect(sameValues({ tags: "t1" }, { tags: ["t1"] })).toBe(false);
    expect(emptyRow(STAGES)).toEqual({
      stage: null,
      share: null,
      days: null,
      paid: false,
      day: null,
      at: null,
      note: null,
    });
    expect(
      valuesToSave(DEFINITION, {
        tags: ["t1", "t2", "t1"],
        stages: [
          { stage: " kabul ", share: 2000, paid: "yes", note: "  ", x: 1 },
          null,
        ],
        name: " A ",
        locked: [{}],
      })
    ).toEqual({
      tags: ["t1", "t2"],
      stages: [
        {
          stage: "kabul",
          share: 2000,
          days: null,
          paid: false,
          day: null,
          at: null,
          note: null,
        },
        emptyRow(STAGES),
      ],
      name: "A",
    });
    expect(valuesToSave(DEFINITION, {})).toEqual({
      tags: [],
      stages: [],
      name: null,
    });
  });

  test("should show, check and read a wall clock without a time zone", () => {
    const WALL: FieldDef = { kind: "wall-time", label: "Plan başı" };
    expect(show(WALL, "2026-12-13T09:30")).toBe("13.12.2026 09:30");
    expect(show(WALL, "2026-13-01T09:30")).toBe("2026-13-01T09:30");
    expect(fieldProblem(WALL, "Plan başı", "2026-12-13T09:30", V)).toBeNull();
    for (const wrong of ["2026-12-13T25:00", "2026-12-13 09:30", 5])
      expect(fieldProblem(WALL, "Plan başı", wrong, V)).toBe(
        V.date("Plan başı")
      );
    expect(fromWallInput("2026-12-13T09:30:15")).toBe("2026-12-13T09:30");
    expect(fromWallInput("")).toBeNull();
  });

  test("a rows field's references read by name in a list, blank until known", () => {
    const PARTS = {
      kind: "rows",
      label: "Parçalar",
      columns: {
        part: { kind: "ref", label: "Parça", record: "part", display: "name" },
        count: { kind: "integer", label: "Adet" },
      },
    } as unknown as FieldDef;
    const row = {
      parts: [
        { part: "p1", count: 2 },
        { part: "p2", count: 1 },
      ],
      tags: ["t1"],
    };
    const names = shownRefs(
      (key, held) =>
        key === "parts.part" && held[key] === "p1" ? "Boya" : undefined,
      "parts",
      PARTS,
      row
    );
    expect(names).toEqual({ p1: "Boya" });
    expect(show(PARTS, row.parts, names)).toBe("Boya | 2;  | 1");
    expect(shownRefs(() => undefined, "parts", PARTS, {})).toEqual({});
    expect(shownRefs(() => "Acil", "tags", TAGS, row)).toBe("Acil");
  });
});
