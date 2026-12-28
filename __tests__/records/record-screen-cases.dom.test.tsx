import { ENGINE_KIT_TEXTS } from "@handijitcom/engine-kit";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";

import { DEFAULT_LABELS } from "../../lib/index";
import { recordTerms, RecordScreen } from "../../lib/records";
import { importFieldsOf } from "../../lib/records/import/import-wizard";
import { createProducts, product, PRODUCT } from "./support/products";
import {
  cellOf,
  choose,
  clearToasts,
  ctrl,
  detail,
  field,
  filters,
  flush,
  grid,
  menuButton,
  rowNamed,
  setup,
  starting,
  T,
  term,
  toastButton,
  type,
} from "./support/screen";
import { Ui } from "./support/ui";

afterEach(clearToasts);

const W = DEFAULT_LABELS.wizard;

const pause = async (ms: number): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};
const next = (): void => {
  fireEvent.click(screen.getByRole("button", { name: W.next }));
};

/** The record with nothing optional: no filters, no bulk change, no print, export or import. */
const BARE = {
  ...PRODUCT,
  list: { ...PRODUCT.list, filters: undefined },
  bulk: { remove: false },
  print: false as const,
  export: false as const,
  import: false as const,
};

describe("RecordScreen: what the definition leaves out", () => {
  test("should offer no filters, bulk change, print, export or import, and no test id", async () => {
    const products = createProducts();
    render(
      <Ui>
        <RecordScreen
          definition={BARE}
          client={products.client}
          files={{ print: async () => undefined }}
        />
      </Ui>
    );
    await cellOf("Ayran");
    expect(screen.queryByRole("group", { name: T.list.filters })).toBeNull();
    expect(screen.queryByRole("button", { name: T.print.menu })).toBeNull();
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    expect(
      within(bar).queryByRole("button", { name: T.bulk.update })
    ).toBeNull();
    expect(
      within(bar).queryByRole("button", { name: T.bulk.remove })
    ).toBeNull();
    expect(
      within(bar).queryByRole("button", { name: T.bulk.print })
    ).toBeNull();
    // ⌘P without a print, Delete on a selection whose bulk delete is off.
    ctrl("p");
    fireEvent.click(rowNamed("Çay 500 g"));
    // Without a term the record's key stands in.
    expect(
      screen.getByRole("button", { name: T.list.create("product") })
    ).toBeTruthy();
    expect(
      [...document.querySelectorAll("[data-testid]")].every((element) =>
        element.getAttribute("data-testid")?.startsWith("field-")
      )
    ).toBe(true);
  });

  test("should print the detail only, and filter a reference without a search", async () => {
    const products = createProducts();
    render(
      <Ui>
        <RecordScreen
          definition={{
            ...PRODUCT,
            print: { list: false, detail: { template: "product" } },
          }}
          client={products.client}
          files={{ print: async () => undefined }}
          term={term}
          testId="products"
        />
      </Ui>
    );
    await cellOf("Ayran");
    fireEvent.click(menuButton(T.print.menu));
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent)
    ).toEqual([T.print.detail]);
    fireEvent.click(screen.getByRole("menuitem", { name: T.print.detail }));
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "detail",
      id: "p2",
    });
    fireEvent.click(
      within(filters()).getByRole("combobox", { name: /Tedarikçi/ })
    );
    fireEvent.change(
      within(filters()).getByRole("combobox", { name: /Tedarikçi/ }),
      {
        target: { value: "a" },
      }
    );
    // The search runs after ui's pause; without the choices nothing is asked.
    await pause(350);
    expect(screen.queryByRole("option")).toBeNull();
  });

  test("should print the list on ⌘P when the record prints no detail, and offer only the list and labels", async () => {
    const { products } = setup({
      definition: {
        ...PRODUCT,
        print: {
          list: true,
          label: { template: "shelf-label", fields: ["code"] },
        },
      },
    });
    await cellOf("Ayran");
    grid().focus();
    ctrl("p");
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "list",
      query: expect.anything(),
    });
    fireEvent.click(menuButton(T.print.menu));
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent)
    ).toEqual([T.print.list, T.print.label]);
  });
});

describe("RecordScreen: the rest of the filters", () => {
  test("should filter by a reference, an integer range, a percent range and a date range's end", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(
      within(filters()).getByRole("combobox", { name: /Tedarikçi/ })
    );
    fireEvent.click(await screen.findByRole("option", { name: /Ankara Gıda/ }));
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: { supplier: ["s2"] } })
      )
    );
    fireEvent.click(
      within(filters()).getByRole("button", { name: T.form.clear })
    );
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: {} })
      )
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Raf: En çok" }), {
      target: { value: "5" },
    });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: { shelf: { from: null, to: 5 } } })
      )
    );
    expect(
      within(screen.getByRole("group", { name: "KDV" })).getAllByText("%")
        .length
    ).toBe(2);
    fireEvent.change(screen.getByLabelText("Geliş: En çok"), {
      target: { value: "2026-11-30" },
    });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: {
            shelf: { from: null, to: 5 },
            arrived: { from: null, to: "2026-11-30" },
          },
        })
      )
    );
  });

  test("should drop a failed search of a reference filter", async () => {
    const { options } = setup();
    await cellOf("Ayran");
    options.mockRejectedValue(new Error("Okunamadı."));
    fireEvent.click(
      within(filters()).getByRole("combobox", { name: /Tedarikçi/ })
    );
    fireEvent.change(
      within(filters()).getByRole("combobox", { name: /Tedarikçi/ }),
      {
        target: { value: "a" },
      }
    );
    await waitFor(() => expect(options).toHaveBeenCalledWith("supplier", "a"));
    await flush();
    expect(screen.queryByRole("option")).toBeNull();
  });
});

describe("RecordScreen: the form's other paths", () => {
  test("should save on ⌘↵, ignore a second save while one runs, and change a problem with the value", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    type("phone", "12");
    ctrl("Enter");
    await flush();
    expect(within(detail()).getAllByText(T.validation.phone).length).toBe(1);
    type("phone", "0532 123 45 6");
    expect(within(detail()).getAllByText(T.validation.phone).length).toBe(1);
    type("name", "");
    ctrl("s");
    await flush();
    type("name", "x".repeat(61));
    expect(
      within(detail()).getByText(T.validation.tooLong("Ürün adı", 60))
    ).toBeTruthy();
    type("name", "Ayran 1 L");
    type("phone", "");
    ctrl("Enter");
    ctrl("s");
    await flush();
    expect(products.calls.save).toHaveBeenCalledTimes(1);
  });

  test("should show a rule's sentence without a field above the form", async () => {
    const products = createProducts();
    render(
      <Ui>
        <RecordScreen
          definition={{
            ...PRODUCT,
            rules: (_row, context) =>
              context.isNew
                ? []
                : [
                    {
                      field: "",
                      message: "Bu ürün bu dönemde değiştirilemez.",
                    },
                  ],
          }}
          client={products.client}
          term={term}
          testId="products"
        />
      </Ui>
    );
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    field("name").focus();
    ctrl("s");
    await flush();
    expect(
      within(detail()).getByText("Bu ürün bu dönemde değiştirilemez.")
    ).toBeTruthy();
    expect(products.calls.save).not.toHaveBeenCalled();
  });

  test("should show only the sentence of a refusal naming no field of the form, and say a failed second read after a conflict", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    products.calls.save.mockResolvedValueOnce({
      ok: false,
      code: "LIMIT",
      message: "Bu ürün başka bir kayıtta kullanılıyor.",
      fields: [{ field: "other", message: "x" }],
      details: {},
    } as never);
    type("name", "Ayran 2");
    ctrl("s");
    await flush();
    expect(
      within(detail()).getByText(
        `${T.form.saveFailed}: Bu ürün başka bir kayıtta kullanılıyor.`
      )
    ).toBeTruthy();
    expect(within(detail()).queryByText("x")).toBeNull();
    products.touch("p2", {});
    products.calls.get.mockRejectedValueOnce(new Error("Kayıt okunamadı."));
    ctrl("s");
    await flush();
    expect(
      within(detail()).getByText(`${T.form.saveFailed}: Kayıt okunamadı.`)
    ).toBeTruthy();
  });

  test("should never save the Trash's form, not even by Enter, and say why a restore failed", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    fireEvent.click(screen.getByRole("radio", { name: T.list.trash }));
    fireEvent.click(await cellOf("Ayran"));
    await screen.findByText(T.form.deletedNotice);
    fireEvent.submit(detail().querySelector("form") as HTMLFormElement);
    await flush();
    expect(products.calls.save).not.toHaveBeenCalled();
    products.calls.restore.mockRejectedValueOnce(
      new Error("Bu kayıt geri getirilemez.")
    );
    fireEvent.click(
      within(detail()).getByRole("button", { name: T.form.restore })
    );
    await flush();
    expect(
      screen.getByText(`${T.remove.restoreFailed}: Bu kayıt geri getirilemez.`)
    ).toBeTruthy();
  });

  test("should head a record without a title by the record's name, its tabs too", async () => {
    setup(
      {
        detailTabs: [
          { id: "moves", label: "Hareketler", render: () => <p>Hareket</p> },
        ],
      },
      [product("p9", { name: null, code: "X1" })]
    );
    await cellOf("X1");
    expect(screen.getByRole("heading", { name: "Ürün" })).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Ürün" })).toBeTruthy();
  });

  test("should check a bulk change to a required field first, and close the dialog by its button", async () => {
    setup({ definition: { ...PRODUCT, bulk: { update: ["name"] } } });
    await cellOf("Ayran");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    fireEvent.click(screen.getByRole("button", { name: T.bulk.update }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Ürün adı" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: T.bulk.apply }));
    expect(
      within(dialog).getAllByText(T.validation.required("Ürün adı")).length
    ).toBeGreaterThan(0);
    fireEvent.change(within(dialog).getByTestId("field-name"), {
      target: { value: "Yeni ad" },
    });
    expect(
      within(dialog).queryByText(T.validation.required("Ürün adı"))
    ).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Kapat" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("RecordScreen: the rest of delete, bulk, print and export", () => {
  test("should delete the rest of a bulk delete main partly refuses and read the list again; all refused says nothing", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    // The selection holds a row the detail does not show.
    fireEvent.click(within(rowNamed("Çay 500 g")).getByRole("checkbox"));
    fireEvent.click(within(rowNamed("Ayran")).getByRole("checkbox"));
    products.touch("p1", {});
    fireEvent.click(screen.getByRole("button", { name: T.bulk.remove }));
    await flush();
    expect(screen.getByText(T.remove.done("Ürün", "Ayran"))).toBeTruthy();
    expect(await cellOf("Çay 500 g")).toBeTruthy();
    fireEvent.click(within(rowNamed("Çay 500 g")).getByRole("checkbox"));
    fireEvent.click(within(rowNamed("Simit")).getByRole("checkbox"));
    products.calls.bulkRemove.mockResolvedValueOnce({
      ok: true,
      changed: 0,
      skipped: [
        { id: "p1", code: "X", message: "x" },
        { id: "p3", code: "X", message: "x" },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: T.bulk.remove }));
    await flush();
    expect(screen.queryByText(T.remove.doneMany("0"))).toBeNull();
    expect(await cellOf("Simit")).toBeTruthy();
  });

  test("should keep the detail when the deleted selection does not hold it", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    fireEvent.click(within(rowNamed("Çay 500 g")).getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: T.bulk.remove }));
    await flush();
    expect(products.calls.remove).toHaveBeenCalledWith({
      id: "p1",
      version: 1,
    });
    expect(screen.getByRole("heading", { name: "Ayran" })).toBeTruthy();
    // A new form's selection: no detail to move.
    grid().focus();
    ctrl("n");
    fireEvent.click(within(rowNamed("Ayran")).getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: T.bulk.remove }));
    await flush();
    expect(products.calls.remove).toHaveBeenCalledWith({
      id: "p2",
      version: 1,
    });
  });

  test("should say why a refused bulk delete failed and put the rows back", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    products.calls.bulkRemove.mockResolvedValueOnce({
      ok: false,
      code: "PERMISSION",
      message: "Silme yetkiniz yok.",
      fields: [],
      details: {},
    } as never);
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    expect(
      screen.getByText(`${T.remove.failed}: Silme yetkiniz yok.`)
    ).toBeTruthy();
    expect(within(grid()).getByText("Ayran")).toBeTruthy();
  });

  test("should say why an undo was refused, and how many a bulk change partly skipped", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    products.calls.restore.mockRejectedValueOnce(new Error("Geri alınamaz."));
    fireEvent.click(toastButton(T.remove.undo));
    await flush();
    expect(
      screen.getByText(`${T.remove.restoreFailed}: Geri alınamaz.`)
    ).toBeTruthy();
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    products.calls.bulkUpdate.mockResolvedValueOnce({
      ok: true,
      changed: 1,
      skipped: [{ id: "p1", code: "X", message: "x" }],
    });
    fireEvent.click(screen.getByRole("button", { name: T.bulk.update }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Satışta" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: T.bulk.apply,
      })
    );
    await flush();
    expect(screen.getByText(T.bulk.skipped("1"))).toBeTruthy();
  });

  test("should bring the Trash's selection back from the bar", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    fireEvent.click(screen.getByRole("button", { name: T.bulk.remove }));
    await flush();
    fireEvent.click(screen.getByRole("radio", { name: T.list.trash }));
    await cellOf("Ayran");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    expect(
      within(bar).queryByRole("button", { name: T.bulk.update })
    ).toBeNull();
    expect(
      within(bar).queryByRole("button", { name: T.bulk.print })
    ).toBeNull();
    expect(
      within(bar).queryByRole("button", { name: T.bulk.remove })
    ).toBeNull();
    fireEvent.click(within(bar).getByRole("button", { name: T.form.restore }));
    await flush();
    expect(products.calls.restore).toHaveBeenCalledTimes(2);
    expect(screen.getByText(T.remove.restoredMany("2"))).toBeTruthy();
  });

  test("should print the list on ⌘P with nothing selected, export from the menu's Excel item, and import from the header", async () => {
    const { products, files } = setup({}, []);
    await screen.findByText(T.list.emptyTitle("ürünü"));
    grid().focus();
    ctrl("p");
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "list",
      query: expect.anything(),
    });
    fireEvent.click(menuButton(T.print.menu));
    const detailItem = screen.getByRole("menuitem", { name: T.print.detail });
    expect((detailItem as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(detailItem, { key: "Escape" });
    fireEvent.click(menuButton(T.exporting.menu));
    fireEvent.click(screen.getByRole("menuitem", { name: T.exporting.xlsx }));
    await flush();
    expect(files.saveExport).toHaveBeenLastCalledWith(
      expect.anything(),
      "xlsx"
    );
    expect(
      screen.getByText(T.exporting.done("0", "urunler.xlsx"))
    ).toBeTruthy();
    // The header's import button.
    fireEvent.click(
      screen
        .getAllByRole("button", { name: T.importing.action })
        .find((button) => !grid().contains(button)) as HTMLElement
    );
    expect(
      screen.getByRole("heading", { name: T.importing.title("Ürünler") })
    ).toBeTruthy();
    // ⌘N leaves the import for a new form.
    ctrl("n");
    fireEvent.click(screen.getByRole("button", { name: W.cancel }));
    expect(await screen.findByText(T.list.emptyTitle("ürünü"))).toBeTruthy();
  });

  test("should open the import from the empty list", async () => {
    setup({}, []);
    await screen.findByText(T.list.emptyTitle("ürünü"));
    fireEvent.click(
      within(grid()).getByRole("button", { name: T.importing.action })
    );
    expect(
      screen.getByRole("heading", { name: T.importing.title("Ürünler") })
    ).toBeTruthy();
  });

  test("should say why an export failed in main", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    products.calls.export.mockRejectedValueOnce(new Error("Okunamadı."));
    grid().focus();
    ctrl("E", { shiftKey: true });
    await flush();
    expect(screen.getByText(`${T.exporting.failed}: Okunamadı.`)).toBeTruthy();
  });
});

describe("ImportWizard: the rest of its paths", () => {
  test("should change nothing on a cancelled dialog and say why a read failed", async () => {
    const { files } = setup();
    await cellOf("Ayran");
    grid().focus();
    ctrl("o");
    files.pickImport.mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    expect(screen.queryByText(/urunler\.xlsx/)).toBeNull();
    files.pickImport.mockRejectedValueOnce(new Error("Dosya açılamadı."));
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    expect(
      screen.getByText(`${T.importing.failed}: Dosya açılamadı.`)
    ).toBeTruthy();
  });

  test("should name an untitled column, skip an empty one, and list problems without a field, with an unknown one, and past fifty", async () => {
    const { products, files } = setup();
    await cellOf("Ayran");
    files.pickImport.mockResolvedValueOnce({
      fileName: "x.csv",
      headers: ["Ürün adı", "", "Ürün kodu"],
      rows: [["Su", null, "U1"]],
      firstRow: 3,
    });
    products.calls.importPreview.mockResolvedValueOnce({
      createCount: 0,
      updateCount: 0,
      errorCount: 52,
      warningCount: 0,
      rows: [
        {
          row: 3,
          action: "error",
          id: null,
          issues: [{ field: "", message: "Satır boş." }],
          warnings: [],
        },
        {
          row: 4,
          action: "error",
          id: null,
          issues: [{ field: "colour", message: "Renk okunamadı." }],
          warnings: [],
        },
        { row: 5, action: "create", id: null, issues: [], warnings: [] },
        ...Array.from({ length: 50 }, (_, index) => ({
          row: 6 + index,
          action: "error" as const,
          id: null,
          issues: [{ field: "name", message: "Ürün adı boş." }],
          warnings: [],
        })),
      ],
    });
    grid().focus();
    ctrl("o");
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    next();
    await flush();
    choose(starting(T.importing.column("Stok")), `B · ${T.importing.untitled}`);
    expect(screen.queryByText(T.importing.example(""))).toBeNull();
    next();
    await flush();
    expect(products.calls.importPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        firstRow: 3,
        mapping: expect.objectContaining({ stock: 1 }),
      })
    );
    expect(
      screen.getByText(T.importing.errorRow("3", null, "Satır boş."))
    ).toBeTruthy();
    expect(
      screen.getByText(T.importing.errorRow("4", "colour", "Renk okunamadı."))
    ).toBeTruthy();
    expect(screen.getByText(T.importing.moreErrors("2"))).toBeTruthy();
    // A mapping changed after the dry run runs it again.
    fireEvent.click(screen.getByRole("button", { name: W.back }));
    choose(starting(T.importing.column("Stok")), T.importing.unused);
    next();
    await flush();
    expect(products.calls.importPreview).toHaveBeenCalledTimes(2);
  });

  test("should say what goes in otherwise than the file says it, and not of a row left out", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    const row = {
      id: null,
      issues: [],
      warnings: [{ field: "stock", message: "Stok takibi kapalı." }],
    };
    products.calls.importPreview.mockResolvedValueOnce({
      createCount: 1,
      updateCount: 1,
      errorCount: 0,
      warningCount: 3,
      rows: [
        { ...row, row: 2, action: "create" },
        { ...row, row: 3, action: "update" },
        { ...row, row: 4, action: "skip" },
      ],
    });
    grid().focus();
    ctrl("o");
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    next();
    await flush();
    next();
    await flush();
    const said = screen.getByRole("region", {
      name: T.importing.warnings("2"),
    });
    expect(
      [...said.querySelectorAll("li")].map(({ textContent }) => textContent)
    ).toEqual([
      T.importing.errorRow("2", "Stok", "Stok takibi kapalı."),
      T.importing.errorRow("3", "Stok", "Stok takibi kapalı."),
    ]);
  });

  test("should list the first of many such rows and count the rest", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    products.calls.importPreview.mockResolvedValueOnce({
      createCount: 53,
      updateCount: 0,
      errorCount: 0,
      warningCount: 53,
      rows: Array.from({ length: 53 }, (_, index) => ({
        row: 2 + index,
        action: "create" as const,
        id: null,
        issues: [],
        warnings: [{ field: "stock", message: "Stok takibi kapalı." }],
      })),
    });
    grid().focus();
    ctrl("o");
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    next();
    await flush();
    next();
    await flush();
    expect(
      screen.getByRole("region", { name: T.importing.warnings("53") })
    ).toBeTruthy();
    expect(screen.getByText(T.importing.moreErrors("3"))).toBeTruthy();
  });

  test("should say why main refused a commit and show its report; an undo with skipped rows, and a failed one", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    const toPreview = async (): Promise<void> => {
      grid().focus();
      ctrl("o");
      fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
      await flush();
      next();
      await flush();
      next();
      await flush();
    };
    await toPreview();
    const report = {
      createCount: 0,
      updateCount: 0,
      errorCount: 0,
      warningCount: 0,
      rows: [],
    };
    products.calls.importCommit.mockResolvedValueOnce({
      ok: false,
      code: "CONFLICT",
      message: "Dosyadaki kodlardan biri başka bir kayıtta var.",
      fields: [],
      details: {},
      report,
    });
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    expect(
      screen.getByText(/Dosyadaki kodlardan biri başka bir kayıtta var\./)
    ).toBeTruthy();
    expect(screen.getByText(T.importing.summary("0", "0"))).toBeTruthy();
    products.calls.importCommit.mockResolvedValueOnce({
      ok: false,
      code: "CONFLICT",
      message: "Yine çakışma.",
      fields: [],
      details: {},
    });
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    expect(screen.getByText(/Yine çakışma\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    products.calls.importUndo.mockResolvedValueOnce({
      ok: true,
      done: 1,
      // 8.27.1: the engine's own reasons, each once with its count, the commonest first.
      skipped: [
        { id: 3, reason: ENGINE_KIT_TEXTS.importChanged },
        { id: 4, reason: "Okuması olan personel silinmez." },
        { id: 5, reason: "Okuması olan personel silinmez." },
        { id: 6, reason: "Borcu var." },
        { id: 7, reason: "Hareketi var." },
        { id: 8, reason: "Cihazı var." },
      ],
    });
    fireEvent.click(toastButton(T.importing.undo));
    await flush();
    const first = screen.getByText(
      "2 kayıt geri alınmadı: Okuması olan personel silinmez."
    );
    expect(
      [...(first.parentElement?.children ?? [])].map((line) => line.textContent)
    ).toEqual([
      "2 kayıt geri alınmadı: Okuması olan personel silinmez.",
      "1 kayıt sonradan değiştiği için geri alınmadı.",
      "1 kayıt geri alınmadı: Borcu var.",
      T.importing.moreAlike("2"),
    ]);
    clearToasts();
    await cellOf("Ayran");
    await toPreview();
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    products.calls.importUndo.mockResolvedValueOnce({
      ok: true,
      done: 1,
      skipped: [{ id: 3, reason: "Borcu var." }],
    });
    fireEvent.click(toastButton(T.importing.undo));
    await flush();
    expect(
      screen.getByText("1 kayıt geri alınmadı: Borcu var.").parentElement
        ?.children
    ).toHaveLength(1);
    clearToasts();
    await cellOf("Ayran");
    await toPreview();
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    products.calls.importUndo.mockRejectedValueOnce(
      new Error("Geri alınamadı.")
    );
    fireEvent.click(toastButton(T.importing.undo));
    await flush();
    expect(
      screen.getByText(`${T.remove.restoreFailed}: Geri alınamadı.`)
    ).toBeTruthy();
  });

  test("should take engine-kit's import fields, labelled in the sector's terms", () => {
    const fields = importFieldsOf(PRODUCT, recordTerms(PRODUCT, term));
    expect(fields.find((item) => item.key === "created_by")).toBeUndefined();
    // engine-kit's own reading: the import key is not required (a row without one is new).
    expect(fields.find((item) => item.key === "code")).toMatchObject({
      label: "Ürün kodu",
      type: "code",
      required: false,
    });
    expect(fields.find((item) => item.key === "price")).toMatchObject({
      required: false,
      aliases: ["fiyat"],
    });
    expect(
      importFieldsOf({ ...PRODUCT, import: {} }, recordTerms(PRODUCT)).find(
        (item) => item.key === "name"
      )
    ).toMatchObject({ label: "product.name", required: true, aliases: [] });
  });
});
