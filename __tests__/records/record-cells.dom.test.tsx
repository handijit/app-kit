import { defineRecord } from "@handijitcom/engine-kit";
import { DataTable, useDraftRows } from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider, ReadOnlyProvider } from "../../lib/react";
import { recordTerms, useRecordCells } from "../../lib/records";
import type {
  AnyRecordDefinition,
  CellRow,
  RecordCellsOptions,
  RecordRow,
} from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";

/** One field of every kind a list may show. */
const JOB = defineRecord({
  id: "job",
  module: "atolye",
  class: "document",
  final: "closed_at",
  channel: "job",
  terms: { one: "job", many: "job.plural" },
  fields: {
    name: { kind: "text", label: "Ad", required: true, maxLength: 20 },
    note: { kind: "text", label: "Not", multiline: true },
    code: { kind: "code", label: "Kod" },
    serial: { kind: "code", label: "Seri" },
    phone: { kind: "phone", label: "Telefon" },
    email: { kind: "email", label: "E-posta" },
    tax: { kind: "vkn", label: "VKN" },
    price: { kind: "number", scale: "kurus", label: "Fiyat" },
    unit_price: { kind: "number", scale: "price4", label: "Birim fiyat" },
    amount: {
      kind: "number",
      scale: "kurus",
      label: "Tutar",
      currency: { field: "currency" },
    },
    currency: {
      kind: "choice",
      label: "Döviz",
      required: true,
      default: "TRY",
      options: [
        { value: "TRY", label: "TL" },
        { value: "USD", label: "Dolar" },
      ],
    },
    rate: { kind: "number", scale: "pct2", label: "Oran" },
    year: { kind: "integer", label: "Yıl", grouping: false },
    count: { kind: "integer", label: "Adet", min: -5, max: 99 },
    day: { kind: "date", label: "Gün" },
    hour: { kind: "time-of-day", label: "Saat" },
    at: { kind: "instant", label: "An" },
    start: { kind: "wall-time", label: "Başlangıç" },
    urgent: { kind: "boolean", label: "Acil" },
    reason: {
      kind: "choice",
      label: "Neden",
      visibleWhen: { field: "urgent", is: true },
      options: [
        { value: "road", label: "Yolda kaldı" },
        { value: "work", label: "İşi var" },
      ],
    },
    owner: {
      kind: "ref",
      record: "person",
      display: "name",
      label: "Sahip",
    },
    people: {
      kind: "ref-list",
      record: "person",
      display: "name",
      label: "Kişiler",
    },
    total: { kind: "integer", label: "Toplam", readOnly: true },
    closed_at: { kind: "instant", label: "Kapanış", readOnly: true },
  },
  title: "code",
  rules: (row: Record<string, unknown>) =>
    row["count"] === 13
      ? [{ field: "count", message: "13 olmaz.", code: "INVALID" }]
      : row["count"] === 14
        ? [{ field: "year", message: "Yıl uymuyor.", code: "INVALID" }]
        : [],
  list: {
    columns: [{ field: "code" }],
    defaultSort: { field: "code", direction: "asc" },
  },
} as never) as unknown as AnyRecordDefinition;

const ROW = {
  id: "j1",
  version: 3,
  created_at: "2026-12-01T09:00:00.000Z",
  updated_at: "2026-12-01T09:00:00.000Z",
  deleted_at: null,
  name: "Fren",
  note: null,
  code: "IE1",
  serial: null,
  phone: "+905321234567",
  email: null,
  tax: null,
  price: 12_345,
  unit_price: 10_500,
  amount: 1000,
  currency: "USD",
  rate: 2000,
  year: 2019,
  count: 4,
  day: "2026-12-24",
  hour: "09:30",
  at: "2026-12-24T06:30:00.000Z",
  start: "2026-12-24T09:30",
  urgent: false,
  reason: null,
  owner: "p1",
  people: [],
  total: 7,
  closed_at: null,
} as unknown as RecordRow;

const setup = (
  keys: readonly string[],
  {
    row = ROW,
    stored = row,
    definition = JOB,
    readOnly = null,
    ...options
  }: {
    row?: CellRow;
    /** The record main holds; default the row of the list. */
    stored?: CellRow;
    definition?: AnyRecordDefinition;
    readOnly?: string | null;
  } & Partial<RecordCellsOptions> = {}
) => {
  const save = vi.fn(async (input: unknown) => ({
    ok: true,
    row: { ...stored, ...(input as object), version: 4 },
  }));
  const client = {
    get: vi.fn(async () => ({ ok: true, row: stored })),
    save,
  } as unknown as RecordCellsOptions["client"];
  const Table = (): ReactElement => {
    const cells = useRecordCells<CellRow>({
      definition,
      terms: recordTerms(definition),
      client,
      ...options,
    });
    const columns = keys.map((key): DataTableColumn<CellRow> => ({
      key,
      label: key,
      render: (shown) => String(shown[key] ?? "–"),
      ...cells(key),
    }));
    return <DataTable label="İşler" rows={[row]} columns={columns} />;
  };
  render(
    <AppKitProvider>
      <main>
        <ReadOnlyProvider
          notice={
            readOnly === null
              ? null
              : ({ title: readOnly, tooltip: readOnly } as never)
          }
        >
          <Table />
        </ReadOnlyProvider>
      </main>
    </AppKitProvider>
  );
  return { save, client };
};

const cellOf = (key: string): HTMLElement | null =>
  screen.queryByRole("button", { name: new RegExp(`^${key} `) });
const settle = (ms = 0) =>
  act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
const open = async (key: string): Promise<void> => {
  fireEvent.click(cellOf(key) as HTMLElement);
  await settle();
};
const fieldOf = (key: string): HTMLInputElement =>
  screen.getByLabelText(key, { selector: "input" });
/** Types a value into a cell and presses Enter. */
const write = async (key: string, value: string): Promise<void> => {
  await open(key);
  fireEvent.change(fieldOf(key), { target: { value } });
  fireEvent.keyDown(fieldOf(key), { key: "Enter" });
  await settle();
};
const marks = (): (string | null)[] =>
  screen
    .getAllByRole("columnheader")
    .map((heading) => heading.getAttribute("data-ui-edit"));

describe("useRecordCells", () => {
  test.each([
    ["name", "Balata", "Balata"],
    ["serial", "S-1", "S-1"],
    ["phone", "0533 111 22 33", "+905331112233"],
    ["email", "A@B.com", "a@b.com"],
    ["tax", "1234567890", "1234567890"],
    ["price", "250,5", 25_050],
    ["unit_price", "1,2345", 12_345],
    ["amount", "12", 1200],
    ["rate", "12,5", 1250],
    ["year", "2020", 2020],
    ["count", "-3", -3],
    ["day", "2027-01-02", "2027-01-02"],
    ["hour", "10:45", "10:45"],
    ["at", "2026-12-24T12:00", "2026-12-24T09:00:00.000Z"],
    ["start", "2026-12-24T12:00", "2026-12-24T12:00"],
  ])("should write %s as its form does", async (key, typed, saved) => {
    const { save } = setup([key]);
    await write(key, typed);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "j1",
        version: 3,
        code: "IE1",
        [key]: saved,
      })
    );
  });

  test.each(["price", "day", "hour", "at", "start"])(
    "should empty %s",
    async (key) => {
      const { save } = setup([key]);
      await write(key, "");
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ [key]: null })
      );
    }
  );

  test.each([
    ["price", "250", 25_000],
    ["hour", "10:45", "10:45"],
  ])("should fill an empty %s", async (key, typed, saved) => {
    const { save } = setup([key], { row: { ...ROW, [key]: null } });
    await open(key);
    expect(fieldOf(key).value).toBe("");
    fireEvent.change(fieldOf(key), { target: { value: typed } });
    fireEvent.keyDown(fieldOf(key), { key: "Enter" });
    await settle();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ [key]: saved })
    );
  });

  test("should say why a column is not edited in its cells", () => {
    setup(["code", "note", "people", "owner", "total", "elsewhere"]);
    expect(marks()).toEqual([
      "page",
      "page",
      "page",
      // No choices were given: the reference is changed on its page.
      "page",
      "computed",
      null,
    ]);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  test("should close a document that does not say when it is final", () => {
    const rest = { ...JOB, final: undefined };
    setup(["price"], { definition: rest as AnyRecordDefinition });
    expect(marks()).toEqual(["final"]);
  });

  test.each([
    ["a final document", { row: { ...ROW, closed_at: ROW.created_at } }],
    ["a deleted record", { row: { ...ROW, deleted_at: ROW.created_at } }],
    [
      "a row that does not say whether it is final",
      { row: without("closed_at") },
    ],
    ["a value the row does not carry", { row: without("price") }],
    ["a program that only reads", { readOnly: "Süresi doldu." }],
    ["a user who may not write", { canWrite: false }],
  ])("should keep the cell of %s closed", (_, options) => {
    setup(["price"], options);
    expect(cellOf("price")).toBeNull();
  });

  test("should close an amount whose currency the row does not carry", () => {
    setup(["amount"], { row: without("currency") });
    expect(cellOf("amount")).toBeNull();
  });

  test("should open a field only while its form asks it", async () => {
    setup(["reason"]);
    expect(cellOf("reason")).toBeNull();
  });

  test("should save a choice, none for an optional one", async () => {
    const row = { ...ROW, urgent: true, reason: "road" };
    const { save } = setup(["reason", "currency"], { row });
    await open("reason");
    fireEvent.click(screen.getByRole("option", { name: "–" }));
    await settle();
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ reason: null })
    );
    await open("currency");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.click(screen.getByRole("option", { name: "TL" }));
    await settle();
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ currency: "TRY" })
    );
  });

  test("should turn a yes or no with one press", async () => {
    const { save } = setup(["urgent"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "urgent" }));
    await settle();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ urgent: true })
    );
  });

  test("should check as the form does: the field, then the record's rule", async () => {
    const { save } = setup(["name", "count"]);
    await write("name", " ");
    expect(screen.getByRole("alert").textContent).toBe(
      "Ad boş bırakılamaz; bir değer yazın."
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.keyDown(fieldOf("name"), { key: "Escape" });
    await write("count", "13");
    expect(screen.getByRole("alert").textContent).toBe("13 olmaz.");
    fireEvent.change(fieldOf("count"), { target: { value: "14" } });
    fireEvent.keyDown(fieldOf("count"), { key: "Enter" });
    await settle();
    expect(screen.getByRole("alert").textContent).toBe("Yıl uymuyor.");
    expect(save).not.toHaveBeenCalled();
  });

  test("should show what main refused", async () => {
    const { save } = setup(["name"]);
    const refuse = (fields: object[]) =>
      save.mockResolvedValueOnce({
        ok: false,
        code: "INVALID",
        message: "Kayıt kapalı.",
        fields,
      } as never);
    refuse([{ field: "name", message: "Bu ad kayıtlı." }]);
    await write("name", "Disk");
    expect(screen.getByRole("alert").textContent).toBe("Bu ad kayıtlı.");
    refuse([]);
    fireEvent.keyDown(fieldOf("name"), { key: "Enter" });
    await settle();
    expect(screen.getByRole("alert").textContent).toContain("Kayıt kapalı.");
    save.mockRejectedValueOnce(new Error("disk"));
    fireEvent.keyDown(fieldOf("name"), { key: "Enter" });
    await settle();
    expect(screen.getByRole("alert").textContent).toContain("Kaydedilemedi");
  });

  test("should not write over a value changed elsewhere", async () => {
    const onChanged = vi.fn();
    const stored = { ...ROW, price: 99_900, version: 5 };
    const { save } = setup(["price"], { stored, onChanged });
    await write("price", "10");
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "Bu değer siz yazarken değişti (şimdi: 999,00 TL). Sizinki kalsın isterseniz yeniden kaydedin."
    );
    expect(onChanged).toHaveBeenCalledWith(stored);
  });

  test("should keep a change of another field, and tell the list", async () => {
    const onChanged = vi.fn();
    const stored = { ...ROW, name: "Yeni ad", version: 5 };
    const { save } = setup(["price"], { stored, onChanged });
    await write("price", "10");
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ price: 1000, name: "Yeni ad", version: 5 })
    );
    expect(onChanged).toHaveBeenCalledWith(
      expect.objectContaining({ price: 1000 })
    );
  });

  test("should type a new row through the same cells", async () => {
    const onSave = vi.fn<(row: CellRow) => Promise<null>>(async () => null);
    const Drafts = (): ReactElement => {
      const cells = useRecordCells<CellRow>({
        definition: JOB,
        terms: recordTerms(JOB),
        client: { get: vi.fn(), save: vi.fn() } as never,
      });
      const drafts = useDraftRows<CellRow>({
        blank: () => ({ ...ROW, id: "new" }),
        onSave,
      });
      return (
        <>
          <button type="button" onClick={drafts.add}>
            Satır ekle
          </button>
          <DataTable<CellRow>
            label="İşler"
            rows={[]}
            draftRows={drafts}
            columns={["name", "at", "hour", "currency"].map((key) => ({
              key,
              label: key,
              render: (row: CellRow) => String(row[key] ?? "–"),
              ...cells(key),
            }))}
          />
        </>
      );
    };
    render(
      <AppKitProvider>
        <Drafts />
      </AppKitProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Satır ekle" }));
    await settle();
    const put = async (key: string, value: string): Promise<void> => {
      if (screen.queryByLabelText(key, { selector: "input" }) === null)
        await open(key);
      fireEvent.change(fieldOf(key), { target: { value } });
      fireEvent.keyDown(fieldOf(key), { key: "Enter" });
      await settle();
    };
    await put("name", "Balata");
    await put("at", "2026-12-24T12:00");
    await put("hour", "");
    if (screen.queryByRole("option", { name: "TL" }) === null)
      await open("currency");
    fireEvent.click(screen.getByRole("option", { name: "TL" }));
    await settle();
    const outside = screen.getByRole("button", { name: "Satır ekle" });
    act(() => outside.focus());
    await settle(5);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({
      name: "Balata",
      at: "2026-12-24T09:00:00.000Z",
      hour: null,
      currency: "TRY",
    });
  });

  describe("a reference", () => {
    const options = vi.fn(async () => [
      { value: "p1", label: "Ayşe" },
      { value: "p2", label: "Can" },
    ]);

    test("should list the first choices when it opens and save the chosen one", async () => {
      const refLabels = vi.fn(async () => new Map([["p1", "Ayşe Kaya"]]));
      const { save } = setup(["owner"], { options, refLabels });
      await open("owner");
      expect(options).toHaveBeenCalledWith("person", "");
      expect(refLabels).toHaveBeenCalledWith("person", ["p1"]);
      expect(screen.getByRole("combobox").textContent).toBe("Ayşe");
      fireEvent.click(screen.getByRole("option", { name: "Can" }));
      await settle();
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ owner: "p2" })
      );
    });

    test("should be chosen in a new row, which keeps its name", async () => {
      const onSave = vi.fn<(row: CellRow) => Promise<null>>(async () => null);
      const Drafts = (): ReactElement => {
        const cells = useRecordCells<CellRow>({
          definition: JOB,
          terms: recordTerms(JOB),
          client: { get: vi.fn(), save: vi.fn() } as never,
          options,
        });
        const drafts = useDraftRows<CellRow>({
          blank: () => ({ ...ROW, id: "new", owner: null }),
          onSave,
        });
        return (
          <>
            <button type="button" onClick={drafts.add}>
              Satır ekle
            </button>
            <DataTable<CellRow>
              label="İşler"
              rows={[]}
              draftRows={drafts}
              columns={[
                {
                  key: "owner",
                  label: "owner",
                  render: (row: CellRow) => String(row.owner__display ?? "–"),
                  ...cells("owner"),
                },
              ]}
            />
          </>
        );
      };
      render(
        <AppKitProvider>
          <Drafts />
        </AppKitProvider>
      );
      const add = screen.getByRole("button", { name: "Satır ekle" });
      fireEvent.click(add);
      await settle();
      if (screen.queryByRole("option", { name: "Can" }) === null)
        await open("owner");
      fireEvent.click(screen.getByRole("option", { name: "Can" }));
      await settle();
      expect(cellOf("owner")?.textContent).toContain("Can");
      act(() => add.focus());
      await settle(5);
      expect(onSave.mock.calls[0]?.[0]).toMatchObject({
        owner: "p2",
        owner__display: "Can",
      });
    });

    test("should offer only what its filters let through, and keep the name of a value they leave out", async () => {
      const working = vi.fn(async () => [{ value: "p2", label: "Can" }]);
      const refLabels = vi.fn(async () => new Map([["p1", "Ayşe Kaya"]]));
      setup(["owner"], {
        options: working,
        refLabels,
        refFilters: { owner: { active: true } },
      });
      await open("owner");
      expect(working).toHaveBeenCalledWith("person", "", { active: true });
      expect(screen.getByRole("combobox").textContent).toBe("Ayşe Kaya");
      expect(screen.getByRole("option", { name: "Can" })).toBeTruthy();
    });

    test("should name its value from the row, or read it, and never show an id", async () => {
      const none = vi.fn(async () => []);
      const refLabels = vi.fn(async () => new Map([["p1", "Ayşe Kaya"]]));
      setup(["owner"], { options: none, refLabels });
      await open("owner");
      expect(screen.getByRole("combobox").textContent).toBe("Ayşe Kaya");
      expect(screen.getByRole("option").textContent).toBe("Ayşe Kaya");
    });

    test("should say it is loading while the name cannot be read", async () => {
      const refLabels = vi.fn(async () => Promise.reject(new Error("yok")));
      setup(["owner"], { options: vi.fn(async () => []), refLabels });
      await open("owner");
      expect(screen.getByRole("combobox").textContent).toBe("Yükleniyor…");
    });

    test("should take the row's own name, and an empty value back", async () => {
      const row = { ...ROW, owner__display: "Ayşe K." };
      const refLabels = vi.fn();
      const { save } = setup(["owner"], {
        row,
        options: vi.fn(async () => []),
        refLabels,
      });
      await open("owner");
      expect(refLabels).not.toHaveBeenCalled();
      expect(screen.getByRole("combobox").textContent).toBe("Ayşe K.");
      fireEvent.click(screen.getByRole("button", { name: "Seçimi kaldır" }));
      await settle();
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ owner: null })
      );
    });

    test("should open empty for a row without one", async () => {
      setup(["owner"], { row: { ...ROW, owner: null }, options });
      await open("owner");
      expect(screen.getByRole("combobox").textContent).toBe("Seçin");
    });
  });
});

function without(key: string): CellRow {
  return Object.fromEntries(
    Object.entries(ROW).filter(([name]) => name !== key)
  ) as CellRow;
}
