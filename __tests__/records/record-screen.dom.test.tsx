import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LABELS } from "../../lib/index";
import { ReadOnlyProvider } from "../../lib/react";
import { RECORD_KEYS, RecordTextsProvider } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { product, PRODUCT } from "./support/products";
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
  toastButton,
  type,
} from "./support/screen";

afterEach(clearToasts);

describe("RecordScreen: the list", () => {
  test("should show the first page in the definition's order and the sector's words, and the next one near the end", async () => {
    const { products } = setup();
    expect(await cellOf("Ayran")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ürünler" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /Ürün adı/ })).toBeTruthy();
    // A column without a width of its own starts narrow: its header and cells set its width.
    expect(
      (grid().querySelector(".hd-table__header") as HTMLElement).style
        .gridTemplateColumns
    ).toContain("minmax(4rem, 1fr)");
    expect(within(grid()).getByText("125,50 TL")).toBeTruthy();
    expect(within(grid()).getByText("Rize Çay A.Ş.")).toBeTruthy();
    expect(within(grid()).getAllByText("İçecek").length).toBe(2);
    expect(screen.getByText("2 / 3 kayıt")).toBeTruthy();
    expect(products.calls.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sort: { field: "name", direction: "asc" },
        deleted: "exclude",
        cursor: null,
        limit: 100,
      })
    );
    expect(within(grid()).queryByText("Simit")).toBeNull();
    fireEvent.scroll(grid());
    expect(await cellOf("Simit")).toBeTruthy();
    expect(products.calls.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: "2" })
    );
    expect(screen.getByText("3 kayıt")).toBeTruthy();
  });

  test("should search after a pause, focus the box on ⌘F, go to the list on ↓, and offer to clear when nothing is found", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    grid().focus();
    ctrl("f");
    const search = screen.getByRole("searchbox", { name: T.list.searchLabel });
    expect(document.activeElement).toBe(search);
    expect((search as HTMLInputElement).placeholder).toBe(
      T.list.searchPlaceholder("Ctrl+F")
    );
    fireEvent.change(search, { target: { value: "sim" } });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "sim" })
      )
    );
    expect(await cellOf("Simit")).toBeTruthy();
    await waitFor(() => expect(within(grid()).queryByText("Ayran")).toBeNull());
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(document.activeElement).toBe(grid());
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(await screen.findByText(T.list.noMatch)).toBeTruthy();
    expect(screen.getByText(T.list.noMatchDescription)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.list.clearFilters }));
    expect(await cellOf("Ayran")).toBeTruthy();
    expect((search as HTMLInputElement).value).toBe("");
  });

  test("should keep any other key typed in the search box there", async () => {
    setup();
    await cellOf("Ayran");
    const search = screen.getByRole("searchbox");
    search.focus();
    fireEvent.keyDown(search, { key: "a" });
    expect(document.activeElement).toBe(search);
  });

  test("should apply the definition's filters at once: a choice, a yes/no, a range, a date range", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    choose(starting("Kategori"), "Yiyecek", filters());
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: { category: ["food"] } })
      )
    );
    expect(await cellOf("Simit")).toBeTruthy();
    choose(starting("Kategori"), "Kategori: Tümü", filters());
    choose(starting("Satışta"), "Satışta: Hayır", filters());
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: { active: false } })
      )
    );
    choose(starting("Satışta"), "Satışta: Evet", filters());
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: { active: true } })
      )
    );
    choose(starting("Satışta"), "Satışta: Tümü", filters());
    fireEvent.change(screen.getByRole("textbox", { name: "Fiyat: En az" }), {
      target: { value: "20" },
    });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: { price: { from: 2000, to: null } },
        })
      )
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Fiyat: En az" }), {
      target: { value: "" },
    });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: {} })
      )
    );
    fireEvent.change(screen.getByLabelText("Geliş: En az"), {
      target: { value: "2026-11-01" },
    });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: { arrived: { from: "2026-11-01", to: null } },
        })
      )
    );
    fireEvent.change(screen.getByLabelText("Geliş: En az"), {
      target: { value: "" },
    });
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: {} })
      )
    );
  });

  test("should sort by a sortable header (a number from the largest first), not by an unsortable one", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(screen.getByRole("button", { name: "Satış fiyatı" }));
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { field: "price", direction: "desc" } })
      )
    );
    expect(
      within(
        screen.getByRole("columnheader", { name: "Kategori" })
      ).queryByRole("button")
    ).toBeNull();
  });

  test("should say a list cannot be read and read it again", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    products.calls.list.mockRejectedValueOnce(
      new Error("Veri dosyası okunamadı.")
    );
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "a" } });
    expect(await screen.findByText(/Veri dosyası okunamadı\./)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.table.retry })
    );
    expect(await cellOf("Ayran")).toBeTruthy();
  });
});

describe("RecordScreen: write a record", () => {
  test("should open a new form on ⌘N in its first field and say what to fix under each field", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    grid().focus();
    ctrl("n");
    expect(
      screen.getByRole("heading", { level: 2, name: T.form.newTitle("ürün") })
    ).toBeTruthy();
    expect(document.activeElement).toBe(field("name"));
    expect(within(detail()).getByText("Ekleyen")).toBeTruthy();
    expect(within(detail()).getByText(T.form.readOnly)).toBeTruthy();
    expect(
      within(detail()).getByText("Yalnız sizin göreceğiniz not.")
    ).toBeTruthy();
    ctrl("s");
    await flush();
    expect(products.calls.save).not.toHaveBeenCalled();
    expect(
      within(detail()).getAllByText(T.validation.required("Ürün adı")).length
    ).toBeGreaterThan(0);
    expect(within(detail()).getByText(T.form.invalid(1))).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field("name")));
    type("name", "Su 1 L");
    // Fixed: the problem goes at once.
    expect(
      within(detail()).queryByText(T.validation.required("Ürün adı"))
    ).toBeNull();
    type("phone", "123");
    type("vkn", "1234567891");
    ctrl("s");
    await flush();
    expect(within(detail()).getByText(T.validation.phone)).toBeTruthy();
    expect(within(detail()).getByText(T.validation.vkn)).toBeTruthy();
    expect(within(detail()).getByText(T.form.invalid(2))).toBeTruthy();
    type("phone", "0532 123 45 67");
    type("vkn", "");
    // The domain's rule, before main is asked.
    choose(starting("Kategori"), "İçecek", detail());
    type("shelf", "60");
    ctrl("s");
    await flush();
    expect(
      within(detail()).getByText(
        "İçecekler 50'den sonraki raflara konmaz; rafı değiştirin."
      )
    ).toBeTruthy();
    type("shelf", "5");
    type("price", "7,5");
    fireEvent.click(
      within(detail()).getByRole("button", { name: T.form.save })
    );
    await flush();
    expect(products.calls.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Su 1 L",
        phone: "+905321234567",
        price: 750,
        shelf: 5,
        category: "drink",
        vkn: null,
      })
    );
    expect(products.calls.save.mock.calls[0]?.[0]).not.toHaveProperty(
      "created_by"
    );
    expect(screen.getByText(T.form.created("Su 1 L"))).toBeTruthy();
    // The new row is on the list and in the detail, at once.
    expect(within(grid()).getByText("Su 1 L")).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 2, name: "Su 1 L" })
    ).toBeTruthy();
    expect(field("created_by").value).toBe("Ayşe");
  });

  test("should start no record the program opens itself, and still edit one", async () => {
    setup({ canCreate: false });
    await cellOf("Ayran");
    expect(
      screen.queryByRole("button", { name: T.list.create("ürün") })
    ).toBeNull();
    grid().focus();
    ctrl("n");
    expect(
      screen.queryByRole("heading", {
        level: 2,
        name: T.form.newTitle("ürün"),
      })
    ).toBeNull();
  });

  test("should offer no first record in an empty list it cannot start", async () => {
    setup({ canCreate: false }, []);
    expect(await screen.findByText(T.list.emptyNone)).toBeTruthy();
    expect(screen.queryByText(T.list.emptyAction("ürün"))).toBeNull();
  });

  test("should save and open the next new form at once on ⌘⇧S", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(
      screen.getByRole("button", { name: T.list.create("ürün") })
    );
    type("name", "Gazoz");
    ctrl("S", { shiftKey: true });
    await flush();
    expect(products.calls.save).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("heading", { level: 2, name: T.form.newTitle("ürün") })
    ).toBeTruthy();
    expect(field("name").value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(field("name")));
    type("name", "Soda");
    fireEvent.click(
      within(detail()).getByRole("button", { name: T.form.saveAndNew })
    );
    await flush();
    expect(products.calls.save).toHaveBeenCalledTimes(2);
    expect(within(grid()).getByText("Soda")).toBeTruthy();
    expect(screen.getByText("4 / 5 kayıt")).toBeTruthy();
  });

  test("should open a row from the cursor, save it at its version on ⌘S, and put it back on Vazgeç", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Çay 500 g"));
    expect(
      screen.getByRole("heading", { level: 2, name: "Çay 500 g" })
    ).toBeTruthy();
    expect(field("price").value).toBe("125,50");
    const cancel = within(detail()).getByRole("button", {
      name: T.form.cancel,
    }) as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);
    type("name", "Çay 1 kg");
    expect(cancel.disabled).toBe(false);
    fireEvent.click(cancel);
    expect(field("name").value).toBe("Çay 500 g");
    type("name", "Çay 1 kg");
    fireEvent.keyDown(field("name"), { key: "s", ctrlKey: true });
    await flush();
    expect(products.calls.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p1", version: 1, name: "Çay 1 kg" })
    );
    expect(screen.getByText(T.form.saved("Çay 1 kg"))).toBeTruthy();
    expect(within(grid()).getByText("Çay 1 kg")).toBeTruthy();
    // The saved version replaces the untouched form: a second save goes at the next version.
    type("name", "Çay 2 kg");
    ctrl("s");
    await flush();
    expect(products.calls.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "p1", version: 2, name: "Çay 2 kg" })
    );
  });

  test("should put main's refusal on its field (a duplicate code), with the reason above", async () => {
    setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    type("code", "U001");
    ctrl("s");
    await flush();
    expect(
      within(detail()).getByText(
        "Bu ürün kodu başka bir üründe var; başka bir kod yazın."
      )
    ).toBeTruthy();
    expect(
      within(detail()).getByText(
        `${T.form.saveFailed}: Bu kod başka bir üründe var.`
      )
    ).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field("code")));
  });

  test("should say nothing changed and what to do after a failure without a sentence", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    products.calls.save.mockRejectedValueOnce(new Error(""));
    type("name", "Ayran 1 L");
    ctrl("s");
    await flush();
    expect(
      within(detail()).getByText(
        `${T.form.saveFailed}; ${DEFAULT_LABELS.errors.unchanged}`
      )
    ).toBeTruthy();
  });

  test("should open the comparison for a record changed meanwhile and save the choice at the newer version", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Çay 500 g"));
    products.touch("p1", { price: 9_900 });
    type("name", "Çay 1 kg");
    ctrl("s");
    await flush();
    expect(screen.getByText(T.form.conflictTitle)).toBeTruthy();
    const table = screen.getByRole("table", { name: T.form.conflictCompare });
    expect(within(table).getByText("99,00 TL")).toBeTruthy();
    expect(within(table).getByText("Çay 1 kg")).toBeTruthy();
    // My side's reference reads its name from the record as it was opened.
    expect(within(table).getAllByText("Rize Çay A.Ş.").length).toBe(2);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(
      screen.getByRole("radio", {
        name: `Satış fiyatı: ${DEFAULT_LABELS.comparison.take(T.form.conflictTheirs)}`,
      })
    );
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.comparison.apply })
    );
    await flush();
    expect(products.calls.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "p1",
        version: 2,
        name: "Çay 1 kg",
        price: 9_900,
      })
    );
    expect(screen.getByText(T.form.saved("Çay 1 kg"))).toBeTruthy();
  });

  test("should open the newer version as it is when asked", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Çay 500 g"));
    products.touch("p1", { name: "Çay (yeni)" });
    type("name", "Çay 1 kg");
    ctrl("s");
    await flush();
    fireEvent.click(
      screen.getByRole("button", { name: T.form.conflictLoadTheirs })
    );
    expect(field("name").value).toBe("Çay (yeni)");
  });

  test("should search the other record's rows in a ref field and show its name", async () => {
    const { options } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Çay 500 g"));
    const supplier = field("supplier");
    expect(supplier.textContent).toContain("Rize Çay A.Ş.");
    fireEvent.click(within(supplier).getByRole("combobox"));
    await flush();
    expect(options).toHaveBeenCalledWith("supplier", "");
    fireEvent.click(screen.getByRole("option", { name: /Ankara Gıda/ }));
    expect(field("supplier").textContent).toContain("Ankara Gıda");
  });

  test("should keep a half-filled form as a draft and offer it back", async () => {
    const { store, view, element } = setup();
    await cellOf("Ayran");
    grid().focus();
    ctrl("n");
    type("name", "Yarım kalan");
    view.unmount();
    expect(store.keys()).toEqual(["product:new"]);
    render(element);
    await cellOf("Ayran");
    grid().focus();
    ctrl("n");
    expect(screen.getByText(T.drafts.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.drafts.restore }));
    expect(field("name").value).toBe("Yarım kalan");
  });
});

describe("RecordScreen: delete and undo", () => {
  test("should delete at once on Delete with no question, and bring it back from the notice", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    grid().focus();
    fireEvent.keyDown(grid(), { key: "Delete" });
    expect(within(grid()).queryByText("Ayran")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    await flush();
    expect(products.calls.remove).toHaveBeenCalledWith({
      id: "p2",
      version: 1,
    });
    expect(screen.getByText(T.remove.done("Ürün", "Ayran"))).toBeTruthy();
    // The cursor moved on to the next row.
    expect(
      screen.getByRole("heading", { level: 2, name: "Çay 500 g" })
    ).toBeTruthy();
    fireEvent.click(toastButton(T.remove.undo));
    await flush();
    expect(products.calls.restore).toHaveBeenCalledWith({
      id: "p2",
      version: 2,
    });
    expect(screen.getByText(T.remove.restored("Ayran"))).toBeTruthy();
    expect(await cellOf("Ayran")).toBeTruthy();
  });

  test("should move the cursor to the row before when the last one goes", async () => {
    setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Çay 500 g"));
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    expect(
      screen.getByRole("heading", { level: 2, name: "Ayran" })
    ).toBeTruthy();
  });

  test("should put a refused delete back and say why; Delete in a field types", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    fireEvent.keyDown(field("name"), { key: "Delete" });
    expect(products.calls.remove).not.toHaveBeenCalled();
    products.touch("p2", {});
    fireEvent.keyDown(grid(), { key: "Backspace", ctrlKey: true });
    await flush();
    expect(
      screen.getByText(`${T.remove.failed}: Bu kayıt siz silerken değişti.`)
    ).toBeTruthy();
    expect(within(grid()).getByText("Ayran")).toBeTruthy();
  });

  test("should list deleted records in the Trash and bring one back from its detail", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    fireEvent.click(screen.getByRole("radio", { name: T.list.trash }));
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ deleted: "only" })
      )
    );
    expect(
      screen.queryByRole("button", { name: T.list.create("ürün") })
    ).toBeNull();
    fireEvent.click(await cellOf("Ayran"));
    expect(await screen.findByText(T.form.deletedNotice)).toBeTruthy();
    expect(field("name").tagName).toBe("OUTPUT");
    expect(
      within(detail()).queryByRole("button", { name: T.form.save })
    ).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    // Delete does nothing in the Trash.
    fireEvent.keyDown(grid(), { key: "Delete" });
    expect(products.calls.remove).toHaveBeenCalledTimes(1);
    fireEvent.click(
      within(detail()).getByRole("button", { name: T.form.restore })
    );
    await flush();
    expect(products.calls.restore).toHaveBeenCalledWith({
      id: "p2",
      version: 2,
    });
    expect(screen.getByText(T.remove.restored("Ayran"))).toBeTruthy();
    expect(await screen.findByText(T.list.trashEmpty)).toBeTruthy();
    expect(screen.getByText(T.list.trashEmptyDescription)).toBeTruthy();
    // ⌘N from the Trash goes back to the records with a new form.
    grid().focus();
    ctrl("n");
    await waitFor(() =>
      expect(products.calls.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ deleted: "exclude" })
      )
    );
    expect(
      screen.getByRole("heading", { level: 2, name: T.form.newTitle("ürün") })
    ).toBeTruthy();
  });
});

describe("RecordScreen: bulk actions", () => {
  test("should change a field on every selected record, delete them all and undo", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    expect(within(bar).getByText(T.bulk.selected("2"))).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(within(bar).getByRole("button", { name: T.bulk.update }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Kategori" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(T.bulk.updateTitle("Kategori", "2"))
    ).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    choose(starting("Kategori"), "Yiyecek", dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: T.bulk.apply }));
    await flush();
    expect(products.calls.bulkUpdate).toHaveBeenCalledWith({
      items: [
        { id: "p2", version: 1 },
        { id: "p1", version: 1 },
      ],
      patch: { category: "food" },
    });
    expect(screen.getByText(T.bulk.updated("2"))).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() =>
      expect(within(grid()).getAllByText("Yiyecek").length).toBeGreaterThan(1)
    );
    // Delete the selection: one step, undone from the notice.
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    fireEvent.click(
      within(screen.getByRole("toolbar", { name: T.bulk.label })).getByRole(
        "button",
        { name: T.bulk.remove }
      )
    );
    await flush();
    expect(products.calls.bulkRemove).toHaveBeenCalledWith({
      items: [
        { id: "p2", version: 2 },
        { id: "p1", version: 2 },
      ],
    });
    expect(screen.getByText(T.remove.doneMany("2"))).toBeTruthy();
    fireEvent.click(toastButton(T.remove.undo));
    await flush();
    expect(products.calls.restore).toHaveBeenCalledWith({
      id: "p2",
      version: 3,
    });
    expect(products.calls.restore).toHaveBeenCalledWith({
      id: "p1",
      version: 3,
    });
    expect(screen.getByText(T.remove.restoredMany("2"))).toBeTruthy();
    expect(await cellOf("Ayran")).toBeTruthy();
  });

  test("should say why a bulk change was refused; Escape and the bar's button clear the selection", async () => {
    const { products } = setup();
    await cellOf("Ayran");
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    products.calls.bulkUpdate.mockResolvedValueOnce({
      ok: false,
      code: "PERMISSION",
      message: "Bu işlem için yetkiniz yok.",
      fields: [],
      details: {},
    } as never);
    fireEvent.click(screen.getByRole("button", { name: T.bulk.update }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Satışta" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: T.bulk.apply,
      })
    );
    await flush();
    expect(
      screen.getByText(`${T.bulk.failed}: Bu işlem için yetkiniz yok.`)
    ).toBeTruthy();
    // The dialog stays open after a failure.
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: T.bulk.cancel,
      })
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: T.bulk.clear }));
    expect(screen.queryByRole("toolbar", { name: T.bulk.label })).toBeNull();
    grid().focus();
    fireEvent.keyDown(grid(), { key: " " });
    expect(screen.getByRole("toolbar", { name: T.bulk.label })).toBeTruthy();
    fireEvent.keyDown(grid(), { key: "Escape" });
    expect(screen.queryByRole("toolbar", { name: T.bulk.label })).toBeNull();
  });
});

describe("RecordScreen: print, export, import", () => {
  test("should print the list, the record (⌘P), the selected records and their labels", async () => {
    const { products, files } = setup();
    await cellOf("Ayran");
    fireEvent.click(menuButton(T.print.menu));
    fireEvent.click(screen.getByRole("menuitem", { name: T.print.list }));
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "list",
      query: expect.objectContaining({ deleted: "exclude" }),
    });
    expect(files.print).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "list", template: null })
    );
    fireEvent.click(rowNamed("Ayran"));
    grid().focus();
    ctrl("p");
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "detail",
      id: "p2",
    });
    expect(files.print).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "detail", template: "product" })
    );
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    fireEvent.click(menuButton(T.print.menu));
    fireEvent.click(
      screen.getByRole("menuitem", { name: T.print.selected("2") })
    );
    await flush();
    expect(products.calls.print).toHaveBeenCalledWith({
      kind: "detail",
      id: "p1",
    });
    fireEvent.click(menuButton(T.print.menu));
    fireEvent.click(screen.getByRole("menuitem", { name: T.print.label }));
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "label",
      ids: ["p2", "p1"],
    });
    fireEvent.click(
      within(screen.getByRole("toolbar", { name: T.bulk.label })).getByRole(
        "button",
        { name: T.bulk.print }
      )
    );
    await flush();
    expect(products.calls.print).toHaveBeenLastCalledWith({
      kind: "detail",
      id: "p1",
    });
    products.calls.print.mockResolvedValueOnce({
      ok: false,
      code: "NO_TEMPLATE",
      message: "Şablon bulunamadı.",
      fields: [],
      details: {},
    } as never);
    grid().focus();
    ctrl("p");
    await flush();
    expect(
      screen.getByText(`${T.print.failed}: Şablon bulunamadı.`)
    ).toBeTruthy();
  });

  test("should say that printing and exporting are on their way and take no second press", async () => {
    const { products, files } = setup();
    await cellOf("Ayran");
    const answers: (() => void)[] = [];
    const wait = () =>
      new Promise<never>((resolve) =>
        answers.push(() => resolve(null as never))
      );
    files.print.mockImplementationOnce(wait);
    files.saveExport.mockImplementationOnce(wait);
    fireEvent.click(rowNamed("Ayran"));
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    const print = within(bar).getByRole("button", { name: T.bulk.print });
    const save = screen.getByRole("button", { name: T.exporting.menu });
    fireEvent.click(print);
    grid().focus();
    ctrl("p");
    ctrl("E", { shiftKey: true });
    ctrl("E", { shiftKey: true });
    await flush();
    expect(print.getAttribute("aria-busy")).toBe("true");
    expect(menuButton(T.print.menu).getAttribute("aria-busy")).toBe("true");
    expect(save.getAttribute("aria-busy")).toBe("true");
    expect(products.calls.print).toHaveBeenCalledTimes(1);
    expect(products.calls.export).toHaveBeenCalledTimes(1);
    answers.forEach((answer) => answer());
    await flush();
    expect(print.getAttribute("aria-busy")).not.toBe("true");
    expect(save.getAttribute("aria-busy")).not.toBe("true");
    // The second record's page went out after the first's.
    expect(products.calls.print).toHaveBeenCalledTimes(2);
  });

  test("should export the list as Excel (⌘⇧E) or CSV, and say nothing of a cancelled dialog", async () => {
    const { products, files } = setup();
    await cellOf("Ayran");
    grid().focus();
    ctrl("E", { shiftKey: true });
    await flush();
    expect(products.calls.export).toHaveBeenCalledWith(
      expect.objectContaining({ deleted: "exclude" })
    );
    expect(files.saveExport).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ürünler" }),
      "xlsx"
    );
    expect(
      screen.getByText(T.exporting.done("3", "urunler.xlsx"))
    ).toBeTruthy();
    files.saveExport.mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole("button", { name: T.exporting.menu }));
    fireEvent.click(screen.getByRole("menuitem", { name: T.exporting.csv }));
    await flush();
    expect(files.saveExport).toHaveBeenLastCalledWith(expect.anything(), "csv");
    expect(
      screen.getAllByText(T.exporting.done("3", "urunler.xlsx")).length
    ).toBe(1);
    files.saveExport.mockRejectedValueOnce(new Error("Disk dolu."));
    grid().focus();
    ctrl("E", { shiftKey: true });
    await flush();
    expect(screen.getByText(`${T.exporting.failed}: Disk dolu.`)).toBeTruthy();
  });

  test("should import: the file, its columns matched by their headers, the dry run, the batch and its undo", async () => {
    const { products, files } = setup();
    await cellOf("Ayran");
    grid().focus();
    ctrl("o");
    expect(
      screen.getByRole("heading", { name: T.importing.title("Ürünler") })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.next })
    );
    await flush();
    expect(screen.getByText(T.importing.noFile)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    expect(files.pickImport).toHaveBeenCalled();
    expect(
      screen.getByText(T.importing.picked("urunler.xlsx", "2"))
    ).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.next })
    );
    await flush();
    // The headers found their fields: "Ürün adı", "Ürün kodu", and "Fiyat" by its alias.
    const column = (label: string): HTMLElement =>
      screen.getByRole("combobox", {
        name: starting(T.importing.column(label)),
      });
    expect(column("Ürün adı").textContent).toContain("A · Ürün adı");
    expect(column("Ürün kodu").textContent).toContain("B · Ürün kodu");
    expect(column("Satış fiyatı").textContent).toContain("C · Fiyat");
    expect(screen.getByText(T.importing.example("Su 1 L"))).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    choose(starting(T.importing.column("Ürün adı")), T.importing.unused);
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.next })
    );
    await flush();
    expect(screen.getByText(T.importing.missing("Ürün adı"))).toBeTruthy();
    choose(starting(T.importing.column("Ürün adı")), "A · Ürün adı");
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.next })
    );
    await flush();
    expect(products.calls.importPreview).toHaveBeenCalledWith({
      fileName: "urunler.xlsx",
      rows: [
        ["Su 1 L", "U010", 500],
        ["Gazoz", "U011", 900],
      ],
      mapping: expect.objectContaining({ name: 0, code: 1, price: 2 }),
      firstRow: undefined,
    });
    expect(screen.getByText(T.importing.summary("2", "0"))).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    expect(products.calls.importCommit).toHaveBeenCalled();
    expect(screen.getByText(T.importing.done("2", "0"))).toBeTruthy();
    // Back on the list, which shows the new rows.
    expect(await screen.findByText("2 / 5 kayıt")).toBeTruthy();
    // Taking it back leaves another import under way alone.
    fireEvent.click(screen.getByRole("button", { name: T.importing.action }));
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    fireEvent.click(toastButton(T.importing.undo));
    await flush();
    expect(products.calls.importUndo).toHaveBeenCalledWith(7);
    expect(screen.getByText(T.importing.undone("2"))).toBeTruthy();
    expect(screen.getByText(/^urunler\.xlsx · /)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.cancel })
    );
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.unsavedWork.confirm })
    );
    expect(await screen.findByText("2 / 3 kayıt")).toBeTruthy();
  });

  test("should list a file's problem rows row by row and write nothing", async () => {
    const { products, files } = setup();
    await cellOf("Ayran");
    files.pickImport.mockResolvedValueOnce({
      fileName: "eksik.csv",
      headers: ["Ürün adı", "Ürün kodu"],
      rows: [
        ["", "U020"],
        ["Kola", "U001"],
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: T.importing.action }));
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.next })
    );
    await flush();
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.next })
    );
    await flush();
    // Nothing of a file with a wrong row is written: no count is promised.
    expect(screen.queryByText(T.importing.summary("0", "1"))).toBeNull();
    expect(screen.getByText(T.importing.hasErrors("1"))).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: T.importing.errors("1") })
    ).toBeTruthy();
    expect(
      screen.getByText(T.importing.errorRow("2", "Ürün adı", "Ürün adı boş."))
    ).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    expect(screen.getAllByText(T.importing.hasErrors("1"))).toHaveLength(2);
    expect(products.calls.importCommit).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.wizard.cancel })
    );
    fireEvent.click(
      screen.getByRole("button", { name: DEFAULT_LABELS.unsavedWork.confirm })
    );
    expect(await cellOf("Ayran")).toBeTruthy();
  });

  test("should offer no print, export or import without main's files", async () => {
    setup({ files: {} });
    await cellOf("Ayran");
    expect(screen.queryByRole("button", { name: T.print.menu })).toBeNull();
    expect(screen.queryByRole("button", { name: T.exporting.menu })).toBeNull();
    expect(
      screen.queryByRole("button", { name: T.importing.action })
    ).toBeNull();
    grid().focus();
    ctrl("o");
    expect(
      screen.queryByRole("heading", { name: T.importing.title("Ürünler") })
    ).toBeNull();
  });
});

describe("RecordScreen: empty, read-only, accessible", () => {
  test("should teach how to begin on first use: the record's own words and the shortcut", async () => {
    setup({}, []);
    expect(await screen.findByText(T.list.emptyTitle("ürünü"))).toBeTruthy();
    expect(screen.getByText(T.list.emptyDescription("Ctrl+N"))).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: T.importing.action }).length
    ).toBe(2);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(
      within(grid()).getByRole("button", { name: T.list.emptyAction("ürün") })
    );
    expect(
      screen.getByRole("heading", { level: 2, name: T.form.newTitle("ürün") })
    ).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should grey every write and let no shortcut write in the read-only mode", async () => {
    const notice = {
      message: "Lisansın süresi doldu; kayıtlarınız yerinde.",
      tooltip: "Program şu an yalnız okunur",
    };
    const { products } = setup({}, undefined, (element) => (
      <ReadOnlyProvider notice={notice}>{element}</ReadOnlyProvider>
    ));
    await cellOf("Ayran");
    expect(
      (
        screen.getByRole("button", {
          name: T.list.create("ürün"),
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    grid().focus();
    ctrl("n");
    ctrl("o");
    expect(
      screen.queryByRole("heading", { name: T.form.newTitle("ürün") })
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { name: T.importing.title("Ürünler") })
    ).toBeNull();
    fireEvent.click(rowNamed("Ayran"));
    expect(field("name").tagName).toBe("OUTPUT");
    expect(
      within(detail()).queryByRole("button", { name: T.form.save })
    ).toBeNull();
    fireEvent.keyDown(grid(), { key: "Delete" });
    expect(products.calls.remove).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should take a program's own words and detail tabs", async () => {
    setup(
      {
        detailTabs: [
          {
            id: "moves",
            label: "Hareketler",
            render: (row) => <p>{`${String(row.name)} hareketleri`}</p>,
          },
        ],
      },
      undefined,
      (element) => (
        <RecordTextsProvider texts={{ list: { trash: "Çöp kutusu" } }}>
          {element}
        </RecordTextsProvider>
      )
    );
    await cellOf("Ayran");
    expect(screen.getByRole("radio", { name: "Çöp kutusu" })).toBeTruthy();
    fireEvent.click(rowNamed("Ayran"));
    expect(screen.getByRole("tab", { name: T.form.details })).toBeTruthy();
    expect(field("name").value).toBe("Ayran");
    fireEvent.click(screen.getByRole("tab", { name: "Hareketler" }));
    expect(screen.getByText("Ayran hareketleri")).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should read the list again on a new revision and keep the detail's tab (audit AK3)", async () => {
    const tabs = [
      {
        id: "moves",
        label: "Hareketler",
        render: (row: Record<string, unknown>) => (
          <p>{`${String(row.name)} hareketleri`}</p>
        ),
      },
    ];
    const { products, redraw } = setup({ detailTabs: tabs, revision: 0 });
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    fireEvent.click(screen.getByRole("tab", { name: "Hareketler" }));
    const asked = products.calls.list.mock.calls.length;
    redraw({ detailTabs: tabs, revision: 1 });
    await flush();
    expect(products.calls.list.mock.calls.length).toBeGreaterThan(asked);
    expect(
      screen
        .getByRole("tab", { name: "Hareketler" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(screen.getByText("Ayran hareketleri")).toBeTruthy();
  });

  test("should let the columns give way by the definition's priority, the highest first (audit AK4)", async () => {
    const width = vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockReturnValue(400);
    const definition = {
      ...PRODUCT,
      list: {
        ...PRODUCT.list,
        columns: [
          { field: "name", width: 220 },
          { field: "code", priority: 2 },
          { field: "price", priority: 1 },
          { field: "category", sortable: false },
          { field: "supplier", priority: 1 },
        ],
      },
    } as unknown as typeof PRODUCT;
    setup({ definition });
    await cellOf("Ayran");
    // 36 + 220 + 4 × 64 = 512 over 400: the code goes, then a priority-1 column.
    expect(
      within(grid())
        .getAllByRole("columnheader")
        .map((header) => header.textContent)
        .filter((text) => text !== "")
    ).toEqual(["Ürün adı", "Kategori", "Tedarikçi"]);
    width.mockRestore();
  });

  test("should say once that the program fills the values drawn as text (audit AK2)", async () => {
    setup();
    await cellOf("Ayran");
    fireEvent.click(rowNamed("Ayran"));
    expect(screen.getAllByText(T.form.readOnly)).toHaveLength(1);
    expect(field("created_by").tagName).toBe("OUTPUT");
    expect(field("name").tagName).toBe("INPUT");
  });

  test("should find no axe violation in both themes: the list, a selected row, a form with problems", async () => {
    setup();
    await cellOf("Ayran");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(rowNamed("Ayran"));
    type("name", "");
    ctrl("s");
    await flush();
    expect(
      within(detail()).getAllByText(T.validation.required("Ürün adı")).length
    ).toBeGreaterThan(0);
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

/** Presses a binding as the keyboard map writes it ("Mod+Shift+S"), Ctrl for Mod off a Mac. */
const press = (target: Element, shortcut: string): void => {
  const parts = shortcut.split("+");
  fireEvent.keyDown(target, {
    key: parts.at(-1),
    ctrlKey: parts.includes("Mod"),
    shiftKey: parts.includes("Shift"),
  });
};

describe("RecordScreen: the keyboard map", () => {
  const effects: Record<
    string,
    (context: ReturnType<typeof setup>) => Promise<void>
  > = {
    "records.new": async () => {
      expect(
        screen.getByRole("heading", { name: T.form.newTitle("ürün") })
      ).toBeTruthy();
    },
    "records.save": async ({ products }) => {
      await flush();
      expect(products.calls.save).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByRole("heading", { name: T.form.newTitle("ürün") })
      ).toBeNull();
    },
    "records.save-new": async ({ products }) => {
      await flush();
      expect(products.calls.save).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("heading", { name: T.form.newTitle("ürün") })
      ).toBeTruthy();
    },
    "records.search": async () => {
      expect(document.activeElement).toBe(screen.getByRole("searchbox"));
    },
    "records.remove": async ({ products }) => {
      await flush();
      expect(products.calls.remove).toHaveBeenCalledWith({
        id: "p2",
        version: 1,
      });
    },
    "records.print": async ({ products }) => {
      await flush();
      expect(products.calls.print).toHaveBeenCalledWith({
        kind: "detail",
        id: "p2",
      });
    },
    "records.export": async ({ files }) => {
      await flush();
      expect(files.saveExport).toHaveBeenCalledWith(expect.anything(), "xlsx");
    },
    "records.import": async () => {
      expect(
        screen.getByRole("heading", { name: T.importing.title("Ürünler") })
      ).toBeTruthy();
    },
  };

  test("should give every binding an effect", () => {
    expect(RECORD_KEYS.map((key) => key.id).sort()).toEqual(
      Object.keys(effects).sort()
    );
  });

  test.each(RECORD_KEYS.map((key) => [key.id, key.shortcut] as const))(
    "should run %s on %s",
    async (id, shortcut) => {
      const context = setup();
      await cellOf("Ayran");
      let target: Element = grid();
      if (id === "records.save" || id === "records.save-new") {
        type("name", "Ayran 1 L");
        target = field("name");
      } else grid().focus();
      press(target, shortcut);
      await effects[id]?.(context);
    }
  );
});

describe("product()", () => {
  test("should carry every common column in the sample rows", () => {
    expect(product("x", {})).toMatchObject({
      id: "x",
      version: 1,
      deleted_at: null,
      active: true,
    });
  });
});
