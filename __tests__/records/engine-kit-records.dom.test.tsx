import { defineRecord } from "@handijitcom/engine-kit";
import type { RecordQuery } from "@handijitcom/engine-kit";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { isFinal } from "../../lib/records/final";
import type { AnyRecordDefinition, RecordRow } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import { PRODUCT, product } from "./support/products";
import {
  cellOf,
  clearToasts,
  ctrl,
  detail,
  flush,
  grid,
  rowNamed,
  setup,
  T,
} from "./support/screen";

afterEach(clearToasts);

const open = async (name: string): Promise<void> => {
  fireEvent.click(rowNamed(name));
  await flush();
};
const button = (name: string): HTMLElement | null =>
  screen.queryByRole("button", { name });
const notices = (): string =>
  screen.getByRole("region", { name: "Bildirimler" }).textContent ?? "";

// ------------------------------------------------------------------ final documents

describe("isFinal", () => {
  test("should read a document's final field as data's store does", () => {
    expect(isFinal({ class: "main" }, { done: "x" })).toBe(false);
    expect(isFinal({ class: "document" }, { done: "x" })).toBe(false);
    const document = { class: "document" as const, final: "done" };
    expect(isFinal(document, { done: null })).toBe(false);
    expect(isFinal(document, {})).toBe(false);
    expect(isFinal(document, { done: "2026-11-01" })).toBe(true);
    // A boolean false is a value: data's store holds such a document final too.
    expect(isFinal(document, { done: false })).toBe(true);
  });
});

const INVOICE = {
  ...PRODUCT,
  class: "document",
  final: "arrived",
} as AnyRecordDefinition;
const INVOICES: readonly RecordRow[] = [
  product("p1", { name: "Fatura 1", code: "F1", arrived: "2026-11-01" }),
  product("p2", { name: "Fatura 2", code: "F2" }),
];

describe("RecordScreen: a final document", () => {
  test("should show a final document read-only, with why", async () => {
    setup({ definition: INVOICE }, INVOICES);
    await cellOf("Fatura 1");
    await open("Fatura 1");
    expect(within(detail()).getByText(T.form.finalNotice).textContent).toBe(
      T.form.finalNotice
    );
    expect(within(detail()).queryByRole("button", { name: T.form.save })).toBe(
      null
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should keep an open document writable", async () => {
    setup({ definition: INVOICE }, INVOICES);
    await cellOf("Fatura 2");
    await open("Fatura 2");
    expect(within(detail()).queryByText(T.form.finalNotice)).toBe(null);
    expect(
      within(detail()).getByRole("button", { name: T.form.save }).tagName
    ).toBe("BUTTON");
  });

  test("should not delete a final document, and say why", async () => {
    const { products } = setup({ definition: INVOICE }, INVOICES);
    await cellOf("Fatura 1");
    await open("Fatura 1");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    expect(products.calls.remove).not.toHaveBeenCalled();
    expect(notices()).toContain(T.remove.final("1"));
  });

  test("should delete the open documents of a selection and leave the final ones", async () => {
    const { products } = setup({ definition: INVOICE }, INVOICES);
    await cellOf("Fatura 1");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    expect(products.calls.remove).toHaveBeenCalledTimes(1);
    expect(products.calls.remove).toHaveBeenCalledWith({
      id: "p2",
      version: 1,
    });
    expect(products.calls.bulkRemove).not.toHaveBeenCalled();
    expect(notices()).toContain(T.remove.final("1"));
  });

  test("should name how many final documents stay", () => {
    expect(T.remove.final("3")).toBe(
      "3 kesinleşmiş belge silinemez; iptal ya da iade belgesi kesin."
    );
  });
});

// ------------------------------------------------------------------ permissions

const GUARDED = {
  ...PRODUCT,
  permissions: { read: "products.read", write: "products.write" },
} as AnyRecordDefinition;
const REMOVABLE = {
  ...PRODUCT,
  permissions: {
    read: "products.read",
    write: "products.write",
    remove: "products.remove",
  },
} as AnyRecordDefinition;
const allowing =
  (...keys: string[]) =>
  (key: string): boolean =>
    keys.includes(key);

describe("RecordScreen: permissions", () => {
  test("should say the user may not read the records and ask nothing", async () => {
    const { products } = setup({ definition: GUARDED, can: allowing() });
    await flush();
    expect(
      screen.getByRole("heading", { level: 2, name: T.list.noAccess })
        .textContent
    ).toBe(T.list.noAccess);
    expect(screen.queryByRole("grid")).toBe(null);
    expect(products.calls.list).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should offer nothing that writes without the write permission", async () => {
    const { products } = setup({
      definition: GUARDED,
      can: allowing("products.read"),
    });
    await cellOf("Ayran");
    expect(button(T.list.create("ürün"))).toBe(null);
    expect(button(T.importing.action)).toBe(null);
    await open("Ayran");
    expect(within(detail()).queryByRole("button", { name: T.form.save })).toBe(
      null
    );
    grid().focus();
    ctrl("n");
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    expect(products.calls.remove).not.toHaveBeenCalled();
    expect(screen.queryByText(T.form.newTitle("ürün"))).toBe(null);
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    expect(within(bar).queryByRole("button", { name: T.bulk.update })).toBe(
      null
    );
    expect(within(bar).queryByRole("button", { name: T.bulk.remove })).toBe(
      null
    );
  });

  test("should not offer the first record without the write permission", async () => {
    setup({ definition: GUARDED, can: allowing("products.read") }, []);
    await screen.findByText(T.list.emptyTitle("ürünü"));
    expect(button(T.list.emptyAction("ürün"))).toBe(null);
  });

  test("should write but neither delete nor bring back without the remove permission", async () => {
    const deleted = product("p9", {
      name: "Eski",
      deleted_at: "2026-11-14T09:00:00.000Z",
    });
    const { products } = setup(
      {
        definition: REMOVABLE,
        can: allowing("products.read", "products.write"),
      },
      [product("p1", { name: "Çay" }), deleted]
    );
    await cellOf("Çay");
    expect(button(T.list.create("ürün"))?.tagName).toBe("BUTTON");
    await open("Çay");
    grid().focus();
    fireEvent.keyDown(grid(), { key: "Delete" });
    await flush();
    expect(products.calls.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: T.list.trash }));
    await cellOf("Eski");
    await open("Eski");
    expect(within(detail()).getByText(T.form.deletedNotice).textContent).toBe(
      T.form.deletedNotice
    );
    expect(
      within(detail()).queryByRole("button", { name: T.form.restore })
    ).toBe(null);
    grid().focus();
    fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    expect(within(bar).queryByRole("button", { name: T.form.restore })).toBe(
      null
    );
  });

  test("should allow everything when the program checks no permission", async () => {
    setup({ definition: REMOVABLE });
    await cellOf("Ayran");
    expect(button(T.list.create("ürün"))?.tagName).toBe("BUTTON");
  });

  test("should allow everything to a user who holds every key", async () => {
    setup({
      definition: REMOVABLE,
      can: allowing("products.read", "products.write", "products.remove"),
    });
    await cellOf("Ayran");
    expect(button(T.list.create("ürün"))?.tagName).toBe("BUTTON");
  });
});

// ------------------------------------------------------------------ child records

const MOVEMENT_FIELDS = {
  product_id: {
    kind: "ref",
    record: "product",
    display: "name",
    label: "Ürün",
  },
  qty: { kind: "number", scale: "qty4", label: "Miktar" },
  count: { kind: "integer", label: "Koli" },
  note: { kind: "text", label: "Açıklama" },
  memo: { kind: "text", label: "Not" },
} as const;

const MOVEMENT = defineRecord({
  id: "movement",
  module: "stok",
  class: "main",
  terms: { one: "Hareket", many: "Hareketler" },
  fields: MOVEMENT_FIELDS,
  title: "note",
  list: {
    columns: [
      { field: "product_id" },
      { field: "qty", width: 90 },
      { field: "count" },
      { field: "note" },
      { field: "memo", align: "end" },
    ],
    defaultSort: { field: "note", direction: "asc" },
    filters: [
      { id: "product", label: "Ürün", field: "product_id", kind: "ref" },
    ],
  },
});
const UNFILTERED = defineRecord({
  ...MOVEMENT,
  id: "note",
  list: { ...MOVEMENT.list, filters: [] },
});

const movement = (id: string, productId: string, note: string): RecordRow =>
  ({
    id,
    version: 1,
    created_at: "2026-11-14T09:00:00.000Z",
    updated_at: "2026-11-14T09:00:00.000Z",
    deleted_at: null,
    product_id: productId,
    qty: 25_000,
    count: 3,
    note,
    memo: null,
  }) as RecordRow;

const MOVEMENTS = [
  movement("m1", "p1", "Giriş"),
  movement("m2", "p1", "Çıkış"),
  movement("m3", "p2", "Sayım"),
];

const movementClient = () => ({
  list: vi.fn(async (query: RecordQuery) => {
    const parents = (query.filters?.product ?? []) as readonly string[];
    const rows = MOVEMENTS.filter((row) =>
      parents.includes(row.product_id as string)
    );
    return { rows, nextCursor: null, total: rows.length };
  }),
});

const PARENT = {
  ...PRODUCT,
  children: [
    { record: "movement", via: "product_id", label: "Hareketler" },
    { record: "note", via: "product_id", label: { term: "product.notes" } },
    { record: "absent", via: "product_id", label: "Yok" },
  ],
} as AnyRecordDefinition;

const tab = (name: string): HTMLElement => screen.getByRole("tab", { name });

describe("RecordScreen: child records", () => {
  test("should list the children of the open record in a tab, without the parent column", async () => {
    const client = movementClient();
    const onOpenChild = vi.fn();
    const onCreateChild = vi.fn();
    setup({
      definition: PARENT,
      childRecords: {
        movement: { definition: MOVEMENT, client },
        note: { definition: UNFILTERED, client: movementClient() },
      },
      onOpenChild,
      onCreateChild,
    });
    await cellOf("Çay 500 g");
    await open("Çay 500 g");
    expect(screen.queryByRole("tab", { name: "Yok" })).toBe(null);
    fireEvent.click(tab("Hareketler"));
    await flush();
    expect(client.list).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { product: ["p1"] } })
    );
    const panel = screen.getByRole("tabpanel");
    const table = within(panel).getByRole("grid", { name: "Hareketler" });
    expect(within(table).getByText("Giriş").textContent).toBe("Giriş");
    expect(within(table).queryByText("Sayım")).toBe(null);
    expect(within(table).queryByRole("columnheader", { name: "Ürün" })).toBe(
      null
    );
    expect(
      within(table).getByRole("columnheader", { name: "Miktar" }).textContent
    ).toBe("Miktar");
    fireEvent.doubleClick(within(table).getByText("Giriş"));
    expect(onOpenChild).toHaveBeenCalledWith(
      "movement",
      expect.objectContaining({ id: "m1" })
    );
    fireEvent.click(
      within(panel).getByRole("button", { name: T.children.create })
    );
    expect(onCreateChild).toHaveBeenCalledWith(
      "movement",
      expect.objectContaining({ id: "p1" })
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should say a child without a ref filter on its link cannot be listed", async () => {
    const client = movementClient();
    setup(
      {
        definition: PARENT,
        childRecords: { note: { definition: UNFILTERED, client } },
      },
      undefined
    );
    await cellOf("Çay 500 g");
    await open("Çay 500 g");
    fireEvent.click(tab("product.notes"));
    await flush();
    expect(screen.getByText(T.children.unlisted).textContent).toBe(
      T.children.unlisted
    );
    expect(client.list).not.toHaveBeenCalled();
  });

  test("should say a record has no children yet, and offer neither opening nor adding without the program", async () => {
    setup(
      {
        definition: PARENT,
        childRecords: {
          movement: { definition: MOVEMENT, client: movementClient() },
        },
      },
      [product("p7", { name: "Simit" })]
    );
    await cellOf("Simit");
    await open("Simit");
    fireEvent.click(tab("Hareketler"));
    await flush();
    const panel = screen.getByRole("tabpanel");
    expect(
      within(panel).getByText(T.children.empty("Hareketler")).textContent
    ).toBe("Hareketler yok");
    expect(
      within(panel).queryByRole("button", { name: T.children.create })
    ).toBe(null);
  });

  test("should follow the child's own permissions", async () => {
    const guarded = {
      ...MOVEMENT,
      permissions: { read: "movements.read", write: "movements.write" },
    } as AnyRecordDefinition;
    const view = setup({
      definition: PARENT,
      childRecords: {
        movement: { definition: guarded, client: movementClient() },
      },
      onCreateChild: vi.fn(),
      can: (key) => key !== "movements.read" && key !== "movements.write",
    });
    await cellOf("Çay 500 g");
    await open("Çay 500 g");
    // Without the child's read permission there is no tab, and so no tabs at all.
    expect(screen.queryByRole("tab", { name: "Hareketler" })).toBe(null);
    view.view.unmount();
    setup({
      definition: PARENT,
      childRecords: {
        movement: { definition: guarded, client: movementClient() },
      },
      onCreateChild: vi.fn(),
      can: (key) => key !== "movements.write",
    });
    await cellOf("Çay 500 g");
    await open("Çay 500 g");
    fireEvent.click(tab("Hareketler"));
    await flush();
    expect(
      within(screen.getByRole("tabpanel")).queryByRole("button", {
        name: T.children.create,
      })
    ).toBe(null);
  });
});
