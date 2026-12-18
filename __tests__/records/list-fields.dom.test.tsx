import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  RECORD_TEXTS,
  RecordField,
  RecordFilters,
  recordTerms,
  useRefLabels,
} from "../../lib/records";
import type { FieldDef, FilterValue } from "@handijitcom/engine-kit";
import type {
  AnyRecordDefinition,
  RecordRow,
  RefLabels,
} from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { PRODUCT, product, term } from "./support/products";
import { clearToasts, field, flush, grid, setup } from "./support/screen";
import { Ui } from "./support/ui";

afterEach(clearToasts);

const F = RECORD_TEXTS.form;
const V = RECORD_TEXTS.validation;

const pause = async (ms: number): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

const TAGS = {
  kind: "ref-list",
  label: "Etiketler",
  record: "tag",
  display: "name",
} as const satisfies FieldDef;

const STAGES = {
  kind: "rows",
  label: "Aşamalar",
  maxRows: 2,
  columns: {
    note: { kind: "text", label: "Not" },
    stage: {
      kind: "choice",
      label: "Aşama",
      required: true,
      options: [
        { value: "kabul", label: "Kabul" },
        { value: "onarim", label: "Onarım" },
      ],
    },
    share: { kind: "number", scale: "pct2", label: "Pay" },
    paid: { kind: "boolean", label: "Ödendi" },
  },
} as const satisfies FieldDef;

const TAG_OPTIONS = [
  { value: "t1", label: "Acil" },
  { value: "t2", label: "Garanti" },
];
const searchTags = () =>
  vi.fn(async (_record: string, query: string) =>
    TAG_OPTIONS.filter((option) =>
      option.label.toLocaleLowerCase("tr").includes(query)
    )
  );

/** One field in a form of its own, its value shown as JSON beside it. */
const Harness = ({
  field: def,
  initial,
  options,
  displays,
  error,
  isReadOnly,
  render: renderer,
}: {
  field: FieldDef;
  initial: unknown;
  options?: ReturnType<typeof searchTags>;
  displays?: Record<string, string>;
  error?: string;
  isReadOnly?: boolean;
  render?: () => ReactElement;
}): ReactElement => {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <Ui>
      <main>
        <RecordField
          name="f"
          field={def}
          label="Alan"
          value={value}
          onChange={setValue}
          resolve={(text) => (typeof text === "string" ? text : text.term)}
          options={options}
          displays={displays}
          error={error}
          isReadOnly={isReadOnly}
          render={renderer}
        />
        <output data-testid="value">{JSON.stringify(value)}</output>
      </main>
    </Ui>
  );
};

const value = (): unknown =>
  JSON.parse(screen.getByTestId("value").textContent ?? "null");

describe("RecordField: ref-list", () => {
  test("should show the chosen records as chips that remove them, and add one from main's search", async () => {
    const options = searchTags();
    render(
      <Harness
        field={TAGS}
        initial={["t1", "t9", "t8"]}
        options={options}
        displays={{ t9: "Eski etiket" }}
      />
    );
    // A name main sent wins; one known beforehand comes next; never the id (6.0.1).
    expect(
      await screen.findByRole("button", { name: F.removeChoice("Acil") })
    ).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: F.removeChoice("Eski etiket") })
    ).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: F.removeChoice("Yükleniyor…") })
    ).toBeTruthy();
    expect(options).toHaveBeenCalledWith("tag", "");
    expect(await violationsInBothThemes(screen.getByRole("main"))).toEqual([]);
    fireEvent.click(
      await screen.findByRole("button", { name: F.removeChoice("Yükleniyor…") })
    );
    expect(value()).toEqual(["t1", "t9"]);
    fireEvent.click(
      within(await screen.findByTestId("field-f")).getByRole("combobox")
    );
    // A chosen one is not offered again.
    expect(
      (await screen.findAllByRole("option")).map((item) => item.textContent)
    ).toEqual(["Garanti"]);
    fireEvent.click(await screen.findByRole("option", { name: "Garanti" }));
    expect(value()).toEqual(["t1", "t9", "t2"]);
  });

  test("should show only the names when read-only, and a dash for none", async () => {
    const view = render(
      <Harness
        field={TAGS}
        initial={["t1"]}
        displays={{ t1: "Acil" }}
        isReadOnly
      />
    );
    const group = await screen.findByRole("group", { name: "Alan" });
    expect(group.textContent).toBe("Acil");
    expect(within(group).queryByRole("button")).toBeNull();
    view.unmount();
    render(<Harness field={TAGS} initial={null} isReadOnly />);
    expect(
      (await screen.findByRole("group", { name: "Alan" })).textContent
    ).toBe(RECORD_TEXTS.values.empty);
  });

  test("should pick without a search and take a stray value as none", async () => {
    render(<Harness field={TAGS} initial="t1" />);
    expect(
      within(await screen.findByTestId("field-f")).getByRole("combobox")
        .textContent
    ).toContain(F.choose);
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("RecordField: wall-time", () => {
  test("should edit the company's clock as typed, never through UTC", async () => {
    render(
      <Harness
        field={{ kind: "wall-time", label: "Plan başı" }}
        initial="2026-12-13T09:30"
      />
    );
    const input = (await screen.findByTestId("field-f")) as HTMLInputElement;
    expect(input.type).toBe("datetime-local");
    expect(input.value).toBe("2026-12-13T09:30");
    fireEvent.change(input, { target: { value: "2026-12-14T18:45" } });
    expect(value()).toBe("2026-12-14T18:45");
    fireEvent.change(input, { target: { value: "" } });
    expect(value()).toBeNull();
    expect(input.value).toBe("");
  });
});

describe("RecordField: rows", () => {
  const cell = (row: number, column: string): HTMLElement =>
    screen.getByTestId(`field-f.${String(row)}.${column}`);

  test("should add, fill and remove rows from the keyboard's reach, up to maxRows", async () => {
    render(<Harness field={STAGES} initial={null} />);
    const table = await screen.findByRole("table", { name: "Alan" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent)
    ).toEqual(["Not", `Aşama ${F.required}`, "Pay", "Ödendi", F.rowActions]);
    const add = await screen.findByRole("button", { name: F.addRow });
    fireEvent.click(add);
    // The new row's first cell takes the focus.
    expect(document.activeElement).toBe(cell(0, "note"));
    expect(value()).toEqual([
      { note: null, stage: null, share: null, paid: false },
    ]);
    fireEvent.change(cell(0, "note"), { target: { value: "ilk" } });
    fireEvent.click(
      await screen.findByRole("checkbox", { name: F.cellLabel(1, "Ödendi") })
    );
    fireEvent.click(add);
    expect(document.activeElement).toBe(cell(1, "note"));
    fireEvent.change(cell(1, "note"), { target: { value: "ikinci" } });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(
      await screen.findByRole("textbox", { name: F.cellLabel(2, "Not") })
    ).toBe(cell(1, "note"));
    expect(await violationsInBothThemes(screen.getByRole("main"))).toEqual([]);
    fireEvent.click(
      await screen.findByRole("button", { name: F.removeRow(1) })
    );
    expect(document.activeElement).toBe(add);
    expect(value()).toEqual([
      { note: "ikinci", stage: null, share: null, paid: false },
    ]);
    // The row that moved up keeps its own cell.
    expect((cell(0, "note") as HTMLInputElement).value).toBe("ikinci");
    expect((add as HTMLButtonElement).disabled).toBe(false);
  });

  test("should show each refused cell's problem under it, naming its row and column", async () => {
    const view = render(
      <Harness
        field={STAGES}
        initial={[{ note: "a", stage: "kabul" }, { note: "b" }]}
        error={V.rowsCell(2, V.required("Aşama"))}
      />
    );
    const message = V.rowsCell(2, V.required("Aşama"));
    // Once, under the cell (not again under the table).
    expect((await screen.findAllByText(message)).length).toBe(1);
    // A choice is ui's select: its trigger carries the cell's id and links.
    const control = (row: number, column: string): HTMLElement =>
      document.querySelector(
        `[id$="-${String(row)}-${column}"]`
      ) as HTMLElement;
    const stage = control(1, "stage");
    expect(stage.getAttribute("aria-invalid")).toBe("true");
    expect(
      document.getElementById(stage.getAttribute("aria-describedby") ?? "")
        ?.textContent
    ).toBe(message);
    expect(control(0, "stage").getAttribute("aria-invalid")).not.toBe("true");
    expect(await violationsInBothThemes(screen.getByRole("main"))).toEqual([]);
    view.unmount();
    // A problem of the whole field (too many rows, main's own) stays under the table.
    render(
      <Harness
        field={STAGES}
        initial={[{ note: "a", stage: "kabul" }]}
        error="Aşamalar en çok 2 satır olabilir."
      />
    );
    expect(
      await screen.findByText("Aşamalar en çok 2 satır olabilir.")
    ).toBeTruthy();
  });

  test("should keep a program's own editor and its problem, and draw a read-only table", async () => {
    let view = render(
      <Harness
        field={STAGES}
        initial={[{ note: "a" }]}
        error="Kendi editörünün sorunu"
        render={() => <span>Kendi editörü</span>}
      />
    );
    expect(await screen.findByText("Kendi editörü")).toBeTruthy();
    expect(await screen.findByText("Kendi editörünün sorunu")).toBeTruthy();
    view.unmount();
    view = render(
      <Harness
        field={STAGES}
        initial={[{ note: "a", stage: "onarim", share: 2000, paid: true }]}
        isReadOnly
      />
    );
    await screen.findByRole("table", { name: "Alan" });
    expect(screen.queryByRole("button", { name: F.addRow })).toBeNull();
    expect(screen.queryByRole("button", { name: F.removeRow(1) })).toBeNull();
    expect((cell(0, "note") as HTMLInputElement).readOnly).toBe(true);
    expect(
      (
        (await screen.findByRole("checkbox", {
          name: F.cellLabel(1, "Ödendi"),
        })) as HTMLInputElement
      ).disabled
    ).toBe(true);
    view.unmount();
  });
});

describe("RecordFilters: ref-list", () => {
  test("should filter by any of several records", async () => {
    const definition = {
      ...PRODUCT,
      fields: { ...PRODUCT.fields, tags: TAGS },
      list: {
        ...PRODUCT.list,
        filters: [{ id: "tags", label: "Etiket", field: "tags", kind: "ref" }],
      },
    } as unknown as AnyRecordDefinition;
    const onChange = vi.fn();
    const options = searchTags();
    const Filters = (): ReactElement => {
      const [values, setValues] = useState<Record<string, FilterValue>>({});
      return (
        <Ui>
          <RecordFilters
            definition={definition}
            terms={recordTerms(definition, term)}
            values={values}
            onChange={(id, next) => {
              onChange(id, next);
              setValues(next === null ? {} : { [id]: next });
            }}
            options={options}
          />
        </Ui>
      );
    };
    render(<Filters />);
    const picker = await screen.findByRole("group", { name: "Etiket" });
    fireEvent.click(within(picker).getByRole("combobox"));
    fireEvent.click(await screen.findByRole("option", { name: "Acil" }));
    expect(onChange).toHaveBeenLastCalledWith("tags", ["t1"]);
    fireEvent.click(within(picker).getByRole("combobox"));
    fireEvent.change(
      await screen.findByRole("textbox", { name: F.searchChoice }),
      { target: { value: "gar" } }
    );
    await pause(350);
    fireEvent.click(await screen.findByRole("option", { name: "Garanti" }));
    expect(onChange).toHaveBeenLastCalledWith("tags", ["t1", "t2"]);
    fireEvent.click(
      await screen.findByRole("button", { name: F.removeChoice("Acil") })
    );
    fireEvent.click(
      await screen.findByRole("button", { name: F.removeChoice("Garanti") })
    );
    expect(onChange).toHaveBeenLastCalledWith("tags", null);
  }, 10_000);
});

describe("useRefLabels: ref-list", () => {
  test("should read a ref-list's names and join them, an unread id as it is", async () => {
    const definition = {
      fields: { ...PRODUCT.fields, tags: TAGS },
    } as unknown as AnyRecordDefinition;
    const labels = vi.fn<RefLabels>(
      async (_record, ids) =>
        new Map(ids.filter((id) => id !== "t9").map((id) => [id, `Ad ${id}`]))
    );
    const rows = [
      product("p1", { tags: ["t1", "t9"] } as never),
      product("p2", { tags: ["t9"] } as never),
      product("p3", { tags: null } as never),
    ];
    const { result } = renderHook(() => useRefLabels(definition, rows, labels));
    await flush();
    expect(labels).toHaveBeenCalledWith("tag", ["t1", "t9"]);
    expect(result.current("tags", rows[0] as RecordRow)).toBe("Ad t1, t9");
    expect(result.current("tags", rows[1] as RecordRow)).toBeUndefined();
    expect(result.current("tags", rows[2] as RecordRow)).toBeUndefined();
    const unread = renderHook(() => useRefLabels(definition, rows, undefined));
    expect(unread.result.current("tags", rows[0] as RecordRow)).toBeUndefined();
  });
});

const UNBOUNDED = Object.fromEntries(
  Object.entries(STAGES).filter(([key]) => key !== "maxRows")
) as unknown as FieldDef;

describe("RecordScreen: ref-list and rows", () => {
  const DEFINITION = {
    ...PRODUCT,
    // Without maxRows: engine-kit's 100.
    fields: { ...PRODUCT.fields, tags: TAGS, stages: UNBOUNDED },
    list: {
      ...PRODUCT.list,
      columns: [
        { field: "name", width: 220 },
        { field: "tags" },
        { field: "stages" },
      ],
    },
  } as unknown as AnyRecordDefinition;
  const SEED = [
    product("p1", {
      name: "Ayran",
      tags: ["t1", "t2"],
      stages: [
        { note: "x", stage: "kabul", share: 2000, paid: false },
        { note: null, stage: "onarim", share: 8000, paid: true },
      ],
    } as never),
    product("p2", { name: "Börek", tags: null, stages: [] } as never),
  ];

  test("should list joined names and the rows' text form, and edit both in the form", async () => {
    const labels = vi.fn<RefLabels>(
      async (_record, ids) =>
        new Map(ids.filter((id) => id !== "t2").map((id) => [id, `Ad ${id}`]))
    );
    const { products } = setup(
      { definition: DEFINITION, refLabels: labels },
      SEED
    );
    expect(await within(grid()).findByText("Ad t1, t2")).toBeTruthy();
    expect(
      await within(grid()).findByText("x | Kabul | 20; | Onarım | 80 | Evet")
    ).toBeTruthy();
    // Neither is an order of the list.
    expect(
      within(
        screen.getByRole("columnheader", { name: /Etiketler/ })
      ).queryByRole("button")
    ).toBeNull();
    fireEvent.click(await within(grid()).findByText("Ayran"));
    await flush();
    expect(
      await screen.findByRole("button", { name: F.removeChoice("Ad t1") })
    ).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: F.removeChoice("Yükleniyor…") })
    ).toBeTruthy();
    fireEvent.click(
      await screen.findByRole("button", { name: F.removeChoice("Yükleniyor…") })
    );
    fireEvent.change(field("stages.1.note"), { target: { value: " y " } });
    fireEvent.click(await screen.findByRole("button", { name: F.save }));
    await flush();
    expect(products.client.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "p1",
        tags: ["t1"],
        stages: [
          { note: "x", stage: "kabul", share: 2000, paid: false },
          { note: "y", stage: "onarim", share: 8000, paid: true },
        ],
      })
    );
    fireEvent.click(await within(grid()).findByText("Börek"));
    await flush();
    fireEvent.click(await screen.findByRole("button", { name: F.addRow }));
    fireEvent.click(await screen.findByRole("button", { name: F.save }));
    await flush();
    // The new row lacks its stage: the cell says so, and nothing is sent.
    expect(
      (await screen.findAllByText(V.rowsCell(1, V.required("Aşama")))).length
    ).toBe(1);
    expect(products.client.save).toHaveBeenCalledTimes(1);
    // Cancelling drops the new row with its cells.
    fireEvent.click(await screen.findByRole("button", { name: F.cancel }));
    expect(screen.queryByRole("button", { name: F.removeRow(1) })).toBeNull();
  }, 15_000);
});
