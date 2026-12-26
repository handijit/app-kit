import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  AppShell,
  hasUnsavedWork,
  NavigationProvider,
  useNavigation,
} from "../../lib/react";
import {
  BulkBar,
  createDraftStore,
  ImportWizard,
  memoryStorage,
  recordTerms,
  RecordFilters,
  RecordForm,
} from "../../lib/records";
import type { FilterValues } from "../../lib/records";
import { violationsInBothThemes } from "../support/dom";
import {
  createFiles,
  createProducts,
  product,
  PRODUCT,
} from "./support/products";
import { clearToasts, createOptions, flush, T, term } from "./support/screen";
import { Ui } from "./support/ui";

afterEach(clearToasts);

const terms = recordTerms(PRODUCT, term);

describe("RecordForm", () => {
  test("should read a reference's name from the row's display text by default", async () => {
    const products = createProducts();
    const onSaved = vi.fn();
    render(
      <Ui>
        <main>
          <RecordForm
            definition={PRODUCT}
            terms={terms}
            client={products.client}
            row={product("p1", {
              name: "Çay",
              supplier: "s1",
              supplier__display: "Rize Çay A.Ş.",
              category__display: 5,
            })}
            onSaved={onSaved}
            draftStore={createDraftStore({ storage: memoryStorage() })}
          />
        </main>
      </Ui>
    );
    expect(screen.getByTestId("field-supplier").textContent).toContain(
      "Rize Çay A.Ş."
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.change(screen.getByTestId("field-name"), {
      target: { value: "Çay 1 kg" },
    });
    fireEvent.click(screen.getByRole("button", { name: T.form.save }));
    await flush();
    expect(onSaved).toHaveBeenCalledWith({
      row: expect.objectContaining({ id: "p1", name: "Çay 1 kg" }),
      isNew: false,
      andNew: false,
    });
  });

  test("should bring a deleted record back without telling anyone when nobody listens", async () => {
    const products = createProducts([
      product("p1", { name: "Çay", deleted_at: "2026-11-14T09:30:00.000Z" }, 2),
    ]);
    render(
      <Ui>
        <main>
          <RecordForm
            definition={PRODUCT}
            terms={terms}
            client={products.client}
            row={products.rows()[0] ?? null}
            onSaved={() => undefined}
          />
        </main>
      </Ui>
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: T.form.restore }));
    await flush();
    expect(products.calls.restore).toHaveBeenCalledWith({
      id: "p1",
      version: 2,
    });
    expect(screen.queryByText(T.remove.restoreFailed)).toBeNull();
  });
});

describe("BulkBar", () => {
  test("should count the selection, change a field and clear", async () => {
    const onUpdate = vi.fn(async () => undefined);
    const onClear = vi.fn();
    const onPrint = vi.fn();
    const onRemove = vi.fn();
    render(
      <Ui>
        <main>
          <BulkBar
            definition={PRODUCT}
            terms={terms}
            count={1_200}
            isTrash={false}
            isReadOnly={false}
            fields={["active"]}
            onUpdate={onUpdate}
            onPrint={onPrint}
            onRemove={onRemove}
            onRestore={async () => undefined}
            onClear={onClear}
          />
        </main>
      </Ui>
    );
    const bar = screen.getByRole("toolbar", { name: T.bulk.label });
    expect(within(bar).getByText(T.bulk.selected("1.200"))).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(within(bar).getByRole("button", { name: T.bulk.print }));
    fireEvent.click(within(bar).getByRole("button", { name: T.bulk.remove }));
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
    fireEvent.click(within(bar).getByRole("button", { name: T.bulk.update }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Satışta" }));
    const dialog = screen.getByRole("dialog");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(within(dialog).getByRole("switch", { name: "Satışta" }));
    fireEvent.click(within(dialog).getByRole("button", { name: T.bulk.apply }));
    await flush();
    expect(onUpdate).toHaveBeenCalledWith("active", true);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(within(bar).getByRole("button", { name: T.bulk.clear }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  test("should open no dialog in the read-only mode", () => {
    render(
      <Ui>
        <BulkBar
          definition={PRODUCT}
          terms={terms}
          count={2}
          isTrash={false}
          isReadOnly
          fields={["category"]}
          onUpdate={async () => undefined}
          onRestore={async () => undefined}
          onClear={() => undefined}
        />
      </Ui>
    );
    fireEvent.click(screen.getByRole("button", { name: T.bulk.update }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Kategori" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("RecordFilters", () => {
  test("should draw every filter of the definition, each set at once", async () => {
    const onChange = vi.fn();
    const values: FilterValues = {
      category: ["food"],
      active: false,
      price: { from: 1_000, to: null },
      arrived: { from: null, to: "2026-11-30" },
      supplier: ["s2"],
    };
    render(
      <Ui>
        <main>
          <RecordFilters
            definition={PRODUCT}
            terms={terms}
            values={values}
            onChange={onChange}
            options={createOptions()}
          />
        </main>
      </Ui>
    );
    const group = screen.getByRole("group", { name: T.list.filters });
    expect(
      within(group).getByRole("combobox", { name: /^Kategori/ }).textContent
    ).toContain("Yiyecek");
    expect(
      within(group).getByRole("combobox", { name: /^Satışta/ }).textContent
    ).toContain("Satışta: Hayır");
    expect(
      (
        screen.getByRole("textbox", {
          name: "Fiyat: En az",
        }) as HTMLInputElement
      ).value
    ).toBe("10");
    expect(
      (screen.getByLabelText("Geliş: En çok") as HTMLInputElement).value
    ).toBe("2026-11-30");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.change(screen.getByRole("textbox", { name: "Fiyat: En çok" }), {
      target: { value: "20" },
    });
    expect(onChange).toHaveBeenLastCalledWith("price", {
      from: 1_000,
      to: 2_000,
    });
    fireEvent.change(screen.getByLabelText("Geliş: En az"), {
      target: { value: "2026-11-01" },
    });
    expect(onChange).toHaveBeenLastCalledWith("arrived", {
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });
});

/** The wizard as a screen of a program: the menu beside it, and the import's end moves away. */
const ImportScreen = ({ product = PRODUCT }: { product?: typeof PRODUCT }) => {
  const { navigate, back, route } = useNavigation<{ view: string }>();
  const [{ client, pickImport }] = useState(() => ({
    client: createProducts().client,
    pickImport: createFiles().pickImport,
  }));
  return (
    <main>
      <button onClick={() => navigate({ view: "menu" })}>Menü</button>
      <button onClick={back}>Önceki ekran</button>
      <p>{route.view}</p>
      {route.view === "import" && (
        <ImportWizard
          definition={product}
          terms={terms}
          client={client}
          pickImport={pickImport}
          onDone={() => navigate({ view: "done" })}
          onCancel={() => navigate({ view: "list" })}
        />
      )}
    </main>
  );
};

describe("ImportWizard: the ways out", () => {
  const open = async () => {
    const view = render(
      <Ui>
        <NavigationProvider initial={{ view: "import" }}>
          <ImportScreen />
        </NavigationProvider>
      </Ui>
    );
    await flush();
    return view;
  };
  const press = async (name: string): Promise<void> => {
    fireEvent.click(screen.getByRole("button", { name }));
    await flush();
  };
  const isAsking = (): boolean =>
    screen.queryByRole("button", { name: "Kaydetmeden devam et" }) !== null;

  // Guard: the menu, Back and the window's close dropped the file and its columns without a word.
  test("should ask before the file and its columns are dropped, and keep both on Vazgeç", async () => {
    await open();
    expect(hasUnsavedWork()).toBe(false);
    await press(T.importing.pick);
    expect(hasUnsavedWork()).toBe(true);
    await press("İleri");
    const column = () => screen.getAllByRole("combobox")[0] as HTMLElement;
    fireEvent.click(column());
    fireEvent.click(screen.getByRole("option", { name: T.importing.unused }));
    await press("Menü");
    expect(isAsking()).toBe(true);
    screen.getByText("import");
    const [stay] = screen
      .getAllByRole("button", { name: "Vazgeç" })
      .slice(-1) as [HTMLElement];
    fireEvent.click(stay);
    await flush();
    expect(isAsking()).toBe(false);
    expect(column().textContent).toContain(T.importing.unused);
    await press("Menü");
    await press("Kaydetmeden devam et");
    screen.getByText("menu");
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should ask nothing once the import is written, nor before a file is chosen", async () => {
    await open();
    await press(T.importing.pick);
    await press("İleri");
    await press("İleri");
    await press(T.importing.commit);
    expect(isAsking()).toBe(false);
    screen.getByText("done");
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should leave at once while no file is chosen", async () => {
    await open();
    await press("Menü");
    screen.getByText("menu");
  });

  test("should keep the file and each record's own columns over a change of the record", async () => {
    const other = { ...PRODUCT, id: "other-product" };
    const at = (product: typeof PRODUCT) => (
      <Ui>
        <NavigationProvider initial={{ view: "import" }}>
          <ImportScreen product={product} />
        </NavigationProvider>
      </Ui>
    );
    const view = render(at(PRODUCT));
    await press(T.importing.pick);
    await press("İleri");
    const column = () => screen.getAllByRole("combobox")[0] as HTMLElement;
    const before = column().textContent;
    fireEvent.click(column());
    fireEvent.click(screen.getByRole("option", { name: T.importing.unused }));
    view.rerender(at(other));
    await flush();
    // The other one opens at its first step, the file still chosen, its columns matched anew.
    await press("İleri");
    expect(column().textContent).toBe(before);
    view.rerender(at(PRODUCT));
    await flush();
    await press("İleri");
    expect(column().textContent).toContain(T.importing.unused);
  });
});

describe("ImportWizard", () => {
  test("should name the job once, in the top bar, inside a shell", async () => {
    render(
      <Ui>
        <NavigationProvider initial={{ view: "import" }}>
          <AppShell brand={{ name: "Stok Takip" }} groups={[]}>
            <ImportWizard
              definition={PRODUCT}
              terms={terms}
              client={createProducts().client}
              pickImport={createFiles().pickImport}
              onDone={vi.fn()}
              onCancel={vi.fn()}
            />
          </AppShell>
        </NavigationProvider>
      </Ui>
    );
    await flush();
    expect(screen.getAllByText(T.importing.title("Ürünler"))).toHaveLength(1);
    expect(screen.getAllByText(T.importing.fileDescription)).toHaveLength(1);
  });

  test("should walk the file, the columns and the preview, and give up on Vazgeç", async () => {
    const products = createProducts();
    const files = createFiles();
    const onDone = vi.fn();
    const onCancel = vi.fn();
    render(
      <Ui>
        <main>
          <ImportWizard
            definition={PRODUCT}
            terms={terms}
            client={products.client}
            pickImport={files.pickImport}
            onDone={onDone}
            onCancel={onCancel}
          />
        </main>
      </Ui>
    );
    expect(
      screen.getByRole("heading", { name: T.importing.title("Ürünler") })
    ).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    // The operating system's dialog answers it: marked for qa like ui's FileUpload.
    expect(
      screen
        .getByRole("button", { name: T.importing.pick })
        .hasAttribute("data-qa-native")
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: T.importing.pick }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "İleri" }));
    await flush();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "İleri" }));
    await flush();
    expect(screen.getByText(T.importing.summary("2", "0"))).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: T.importing.commit }));
    await flush();
    expect(onDone).toHaveBeenCalledTimes(1);
    // The host kept it: a new import begins, with nothing to lose.
    expect(screen.getByRole("button", { name: T.importing.pick })).toBeTruthy();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
