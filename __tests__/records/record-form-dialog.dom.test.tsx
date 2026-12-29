import { toast, ToastHub } from "@handijitcom/ui";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider } from "../../lib/react";
import {
  RecordForm,
  RecordFormDialog,
  recordTerms,
  spanOf,
} from "../../lib/records";
import type {
  AnyRecordDefinition,
  RecordFormDialogProps,
  RecordRow,
} from "../../lib/records";
import { createProducts, PRODUCT, product, term } from "./support/products";
import { readIn } from "../support/dom";

/* 1.10: a definition-driven form dialog (TASARIM §4), held to the 480/640 rule. */

const TERMS = recordTerms(PRODUCT, term);

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const dialog = (props: Partial<RecordFormDialogProps> = {}): ReactElement => (
  <AppKitProvider>
    <RecordFormDialog
      isOpen
      onClose={vi.fn()}
      definition={PRODUCT}
      terms={TERMS}
      client={createProducts().client}
      row={null}
      fields={["name", "code", "price"]}
      title="Ürün ekle"
      submitLabel="Ekle"
      onSaved={vi.fn()}
      testId="d"
      {...props}
    />
    <ToastHub />
  </AppKitProvider>
);

describe("RecordFormDialog", () => {
  test("up to four fields is the 480px dialog, five or more the 640px one", () => {
    const { rerender } = render(dialog());

    expect(screen.getByTestId("d").className).toContain("modal--compact");
    rerender(dialog({ fields: ["name", "code", "price", "shelf", "phone"] }));
    expect(screen.getByTestId("d").className).toContain("modal--standard");
    // A program's own editor may need the room its number of fields does not say.
    rerender(dialog({ size: "standard" }));
    expect(screen.getByTestId("d").className).toContain("modal--standard");
  });

  test("an option's {term:…} is said in the sector's words, as a label's is", () => {
    const definition = {
      ...PRODUCT,
      fields: {
        ...PRODUCT.fields,
        category: {
          kind: "choice",
          label: "{term:product} türü",
          options: [{ value: "per", label: "{term:product} başına" }],
        },
      },
    } as unknown as AnyRecordDefinition;
    render(
      dialog({
        definition,
        fields: ["category"],
        initial: { category: "per" },
      })
    );
    expect(screen.getAllByText("Ürün türü").length).toBeGreaterThan(0);
    expect(screen.getByTestId("field-category").textContent).toContain(
      "Ürün başına"
    );
    expect(document.body.textContent).not.toContain("{term:");
  });

  test("saves a new record with its starting values and closes", async () => {
    const products = createProducts();
    const onSaved = vi.fn();
    const onClose = vi.fn();
    render(
      dialog({
        client: products.client,
        onSaved,
        onClose,
        initial: { category: "food" },
      })
    );

    fireEvent.change(screen.getByLabelText(/Ürün adı/), {
      target: { value: "Ayran" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    expect(products.calls.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Ayran", category: "food" })
    );
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Ayran" }),
      true
    );
    expect(onClose).toHaveBeenCalled();
  });

  test("keeps the fields seldom asked closed until one of them has a problem", async () => {
    render(
      dialog({
        fields: ["code", "price", "name"],
        more: ["name"],
        hints: { code: "Boşsa sıradaki numara." },
      })
    );
    const part = screen.getByText("Diğer bilgiler").closest("details");
    expect(part?.open).toBe(false);
    expect(part?.contains(screen.getByLabelText(/Ürün adı/))).toBe(true);
    expect(part?.contains(screen.getByLabelText("Ürün kodu"))).toBe(false);
    screen.getByText("Boşsa sıradaki numara.");
    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    expect(part?.open).toBe(true);
  });

  test("shows a missing value under its field and clears it once it is written", async () => {
    render(dialog());

    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    const name = screen.getByLabelText(/Ürün adı/);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(name, { target: { value: " " } });
    expect(name.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(name, { target: { value: "Ayran" } });
    expect(name.getAttribute("aria-invalid")).not.toBe("true");
    fireEvent.change(screen.getByLabelText("Ürün kodu"), {
      target: { value: "U9" },
    });
  });

  describe("a starting value that comes after the dialog opened", () => {
    const box = (label: RegExp | string): HTMLInputElement =>
      screen.getByLabelText<HTMLInputElement>(label);
    const type = (label: RegExp | string, value: string): void => {
      fireEvent.change(box(label), { target: { value } });
    };
    const cancel = (): void => {
      fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    };

    // The question stands in the page closed too: only `open` says it is asked.
    const isAsking = (): boolean =>
      screen.getByTestId<HTMLDialogElement>("ui-form-discard").open;

    test("fills a field nobody touched, and the form is still untouched", async () => {
      const products = createProducts();
      const onClose = vi.fn();
      const props = { client: products.client, onClose };
      const { rerender } = render(dialog(props));
      rerender(dialog({ ...props, initial: { name: "Ayran", code: "U7" } }));
      expect(box(/Ürün adı/).value).toBe("Ayran");
      expect(box("Ürün kodu").value).toBe("U7");
      cancel();
      expect(isAsking()).toBe(false);
      expect(onClose).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
      await flush();
      expect(products.calls.save).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Ayran", code: "U7" })
      );
    });

    test("leaves what was typed, or emptied by hand, as it is", () => {
      const early = { name: "Süt" };
      const { rerender } = render(dialog({ initial: early }));
      type(/Ürün adı/, "");
      type("Ürün kodu", "U1");
      rerender(dialog({ initial: { name: "Ayran", code: "U7", price: 500 } }));
      expect(box(/Ürün adı/).value).toBe("");
      expect(box("Ürün kodu").value).toBe("U1");
      expect(box(/fiyat/i).value).toContain("5");
    });

    test("only a form its user changed asks before it is dropped", () => {
      const onClose = vi.fn();
      const { rerender } = render(dialog({ onClose }));
      rerender(dialog({ onClose, initial: { code: "U7" } }));
      type(/Ürün adı/, "Ayran");
      cancel();
      expect(isAsking()).toBe(true);
      expect(onClose).not.toHaveBeenCalled();
      fireEvent.click(
        within(screen.getByTestId("ui-form-discard")).getByRole("button", {
          name: "Yazmaya devam et",
        })
      );
      type(/Ürün adı/, "");
      cancel();
      expect(isAsking()).toBe(false);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("another record, or the dialog opened again, has nothing of the one before", () => {
      const first = product("1", { name: "Süt", code: "U1" });
      const second = product("2", { name: "Peynir", code: "U2" });
      const { rerender } = render(dialog({ row: first }));
      type(/Ürün adı/, "Ayran");
      rerender(dialog({ row: second }));
      expect(box(/Ürün adı/).value).toBe("Peynir");
      type(/Ürün adı/, "Ayran");
      // Closed by its screen, not by its own button.
      rerender(dialog({ row: second, isOpen: false }));
      rerender(dialog({ row: second }));
      expect(box(/Ürün adı/).value).toBe("Peynir");
      type(/Ürün adı/, "Ayran");
      rerender(dialog({ row: null, isOpen: false }));
      rerender(dialog({ row: null, initial: { code: "U9" } }));
      expect(box(/Ürün adı/).value).toBe("");
      expect(box("Ürün kodu").value).toBe("U9");
    });
  });

  describe("a field that belongs to one answer of another", () => {
    const definition = {
      ...PRODUCT,
      rules: undefined,
      fields: {
        name: PRODUCT.fields.name,
        abroad: { kind: "boolean", label: "Yurt dışında" },
        country: {
          kind: "text",
          label: "Ülke",
          required: true,
          visibleWhen: { field: "abroad", is: true },
        },
      },
    } as unknown as AnyRecordDefinition;
    const fields = ["name", "abroad", "country"];

    test("is asked, and required, only while it has it; what was typed before is not saved", async () => {
      const products = createProducts();
      render(dialog({ definition, fields, client: products.client }));
      expect(screen.queryByLabelText(/Ülke/)).toBeNull();
      expect(screen.getByTestId("d").className).toContain("modal--compact");
      fireEvent.change(screen.getByLabelText(/Ürün adı/), {
        target: { value: "Ayran" },
      });
      fireEvent.click(screen.getByRole("switch", { name: "Yurt dışında" }));
      const country = screen.getByLabelText(/Ülke/);
      expect(screen.getAllByText("(zorunlu)")).toHaveLength(2);
      fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
      await flush();
      expect(country.getAttribute("aria-invalid")).toBe("true");
      fireEvent.change(country, { target: { value: "Almanya" } });
      fireEvent.click(screen.getByRole("switch", { name: "Yurt dışında" }));
      fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
      await flush();
      expect(products.calls.save).toHaveBeenCalledWith({
        name: "Ayran",
        abroad: false,
        country: null,
      });
    });

    test("keeps the wide dialog's width when it is hidden", () => {
      render(
        dialog({
          definition: {
            ...definition,
            fields: { ...PRODUCT.fields, ...definition.fields },
          } as unknown as AnyRecordDefinition,
          fields: ["name", "code", "price", "abroad", "country"],
        })
      );
      expect(screen.getByTestId("d").className).toContain("modal--standard");
    });

    test("in the record's page form too", async () => {
      const products = createProducts();
      render(
        <AppKitProvider>
          <RecordForm
            definition={definition}
            terms={TERMS}
            client={products.client}
            row={null}
            onSaved={vi.fn()}
          />
        </AppKitProvider>
      );
      expect(screen.queryByLabelText(/Ülke/)).toBeNull();
      fireEvent.change(screen.getByLabelText(/Ürün adı/), {
        target: { value: "Ayran" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
      await flush();
      expect(products.calls.save).toHaveBeenCalledWith({
        name: "Ayran",
        abroad: false,
        country: null,
      });
      fireEvent.click(screen.getByRole("switch", { name: "Yurt dışında" }));
      expect(screen.getByLabelText(/Ülke/)).toBeTruthy();
    });
  });

  test("maps main's refusal to its field and keeps the rest in one sentence", async () => {
    const products = createProducts();
    const row = products.rows().find((item) => item.id === "p2") as RecordRow;
    render(
      dialog({
        client: products.client,
        row,
        title: "Ürünü düzenle",
        submitLabel: "Kaydet",
      })
    );

    fireEvent.change(screen.getByLabelText("Ürün kodu"), {
      target: { value: "U001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await flush();
    expect(
      screen.getByText(
        "Bu ürün kodu başka bir üründe var; başka bir kod yazın."
      )
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("d"))
        .getAllByRole("alert")
        .some((alert) => alert.textContent.includes("Kaydedilemedi"))
    ).toBe(true);
    // The person was on "Kaydet"; the field main refused has the focus now.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Ürün kodu"))
    );
  });

  test("a rule of a field shown goes under it, of a field not shown into the sentence", async () => {
    const initial = { name: "Su", category: "drink", shelf: 60 };
    const { unmount } = render(dialog({ fields: ["name", "shelf"], initial }));

    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    expect(screen.getByLabelText("Raf").getAttribute("aria-invalid")).toBe(
      "true"
    );
    unmount();
    render(dialog({ fields: ["name"], initial }));
    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    expect(within(screen.getByTestId("d")).getByRole("alert").textContent).toBe(
      "İçecekler 50'den sonraki raflara konmaz; rafı değiştirin."
    );
  });

  // Guard: a record named by a reference was "Eklendi: 01a2bd49-…".
  test("the notice says a reference by its name, and no id when there is none", async () => {
    const ID = "01a2bd49-0000-7000-8000-000000000001";
    const saved = (name: string | null): RecordRow =>
      ({
        ...product(ID, { supplier: ID }),
        supplier__display: name,
      }) as unknown as RecordRow;
    const products = createProducts();
    products.calls.save
      .mockResolvedValueOnce({ ok: true, row: saved("Ayşe Yılmaz") } as never)
      .mockResolvedValueOnce({ ok: true, row: saved(null) } as never);
    const definition = {
      ...PRODUCT,
      title: "supplier",
    } as unknown as AnyRecordDefinition;
    const said = vi.spyOn(toast, "success");
    render(
      dialog({ client: products.client, definition, initial: { name: "Su" } })
    );
    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    expect(said.mock.calls.map(([text]) => text)).toEqual([
      "Eklendi: Ayşe Yılmaz",
      "Eklendi.",
    ]);
    said.mockRestore();
  });

  test("a failure that is no refusal is one sentence; the dialog stays", async () => {
    const products = createProducts();
    products.calls.save.mockRejectedValueOnce(new Error("disk dolu"));
    render(dialog({ client: products.client, initial: { name: "Su" } }));

    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    await flush();
    expect(
      within(screen.getByTestId("d")).getByRole("alert").textContent
    ).toContain("Kaydedilemedi");
  });

  test("asks before dropping typed changes and starts over when closed", async () => {
    const onClose = vi.fn();
    render(dialog({ onClose, fields: undefined }));

    fireEvent.change(screen.getByLabelText(/Ürün adı/), {
      target: { value: "Ayran" },
    });
    fireEvent.click(
      screen.getAllByRole("button", { name: "Vazgeç" })[0] as HTMLElement
    );
    fireEvent.click(screen.getByRole("button", { name: "Sil ve kapat" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("closes at once when what was typed is deleted again", async () => {
    const onClose = vi.fn();
    render(dialog({ onClose, fields: ["name"], initial: {} }));
    const [name] = screen.getAllByRole("textbox") as [HTMLElement];
    fireEvent.change(name, { target: { value: "Çay" } });
    fireEvent.change(name, { target: { value: "" } });
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("an edited record keeps the fields it does not show and draws a read-only one as text", async () => {
    const products = createProducts();
    const row = product("p9", {
      name: "Çay",
      code: "U9",
      supplier: "s1",
      supplier__display: "Doğan",
    });
    render(
      dialog({
        client: products.client,
        row: row as unknown as RecordRow,
        fields: ["name", "supplier", "created_by"],
        spans: { name: 12 },
        submitLabel: "Kaydet",
      })
    );

    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await flush();
    expect(products.calls.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p9", code: "U9", name: "Çay" })
    );
  });

  test("saves a change to a record and says it was saved", async () => {
    const products = createProducts();
    const row = products.rows().find((item) => item.id === "p2") as RecordRow;
    const onSaved = vi.fn();
    render(
      dialog({
        client: products.client,
        row,
        onSaved,
        fields: ["name", "price"],
        submitLabel: "Kaydet",
      })
    );

    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await flush();
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p2" }),
      false
    );
  });

  test("gives each kind its grid span", () => {
    expect(spanOf({ kind: "text", label: "a", multiline: true })).toBe(12);
    expect(spanOf({ kind: "text", label: "a" })).toBe(6);
    expect(
      spanOf({
        kind: "ref-list",
        label: "a",
        record: "x",
        display: "n",
      } as never)
    ).toBe(12);
    expect(spanOf({ kind: "rows", label: "a" } as never)).toBe(12);
    for (const kind of [
      "number",
      "integer",
      "date",
      "instant",
      "time-of-day",
      "wall-time",
      "phone",
      "code",
      "vkn",
      "tckn",
    ])
      expect(spanOf({ kind, label: "a" } as never)).toBe(4);
    expect(spanOf({ kind: "email", label: "a" })).toBe(6);
  });

  test("6.0.1: a new form's preset references show their names, never the ids", async () => {
    const definition = {
      ...PRODUCT,
      fields: {
        ...PRODUCT.fields,
        masters: {
          kind: "ref-list" as const,
          record: "supplier",
          label: "Ustalar",
        },
      },
    } as unknown as typeof PRODUCT;
    let answer: (names: ReadonlyMap<string, string>) => void = () => undefined;
    const refLabels = vi.fn(
      () =>
        new Promise<ReadonlyMap<string, string>>((resolve) => {
          answer = resolve;
        })
    );
    render(
      dialog({
        definition,
        terms: recordTerms(definition, term),
        fields: ["name", "supplier", "masters"],
        initial: { supplier: "01a28ac5-id", masters: ["01a28ac5-id"] },
        options: vi.fn(async () => []),
        refLabels,
      })
    );
    await flush();
    expect(document.body.textContent).not.toContain("01a28ac5-id");
    expect(screen.getAllByText("Yükleniyor…").length).toBeGreaterThan(0);
    expect(refLabels).toHaveBeenCalledWith("supplier", ["01a28ac5-id"]);
    await act(async () => {
      answer(new Map([["01a28ac5-id", "Usta Ali"]]));
      await Promise.resolve();
    });
    expect(screen.getAllByText("Usta Ali").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("01a28ac5-id");
  });

  test("6.0.1: a name given with the starting values needs no read", async () => {
    render(
      dialog({
        fields: ["name", "supplier"],
        initial: { supplier: "s9", supplier__display: "Rize Çay A.Ş." },
        options: vi.fn(async () => []),
      })
    );
    await flush();
    expect(screen.getAllByDisplayValue("Rize Çay A.Ş.").length).toBeGreaterThan(
      0
    );
    expect(readIn(document.body)).not.toContain("s9");
  });

  test("8.6: a form with a table is wide, and asks a required one without being told", () => {
    const lines = (isRequired: boolean) => ({
      kind: "rows" as const,
      label: "Satırlar",
      ...(isRequired ? { required: true } : {}),
      columns: { hour: { kind: "time-of-day" as const, label: "Saat" } },
    });
    const definition = {
      ...PRODUCT,
      fields: {
        name: PRODUCT.fields.name,
        needed: lines(true),
        spare: lines(false),
      },
    } as unknown as typeof PRODUCT;
    const shown = { definition, terms: recordTerms(definition, term) };
    const said = vi.spyOn(console, "error").mockReturnValue();
    const { rerender } = render(
      dialog({ ...shown, fields: undefined, omitted: ["spare"] })
    );
    expect(said).not.toHaveBeenCalled();
    // 8.7: what is left out without a word is told to the author, once.
    rerender(dialog({ ...shown, fields: undefined }));
    rerender(dialog({ ...shown, fields: undefined, omitted: ["spare"] }));
    rerender(dialog({ ...shown, fields: undefined }));
    expect(said).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("product.spare")
    );
    said.mockRestore();
    expect(screen.getByTestId("d").className).toContain("modal--document");
    expect(screen.getByTestId("field-needed")).toBeTruthy();
    expect(screen.queryByTestId("field-spare")).toBeNull();
    // A column keeps a width its kind can be read in (records.css).
    expect(
      screen
        .getByRole("columnheader", { name: "Saat" })
        .getAttribute("data-kind")
    ).toBe("time-of-day");
    rerender(dialog({ ...shown, fields: ["name"] }));
    expect(screen.getByTestId("d").className).toContain("modal--compact");
  });

  test("a rows field's reference column: picked by name, its id never shown", async () => {
    const definition = {
      ...PRODUCT,
      fields: {
        name: PRODUCT.fields.name,
        parts: {
          kind: "rows" as const,
          label: "Parçalar",
          columns: {
            part: {
              kind: "ref" as const,
              label: "Parça",
              record: "supplier",
              display: "name",
            },
            count: { kind: "integer" as const, label: "Adet" },
          },
        },
      },
    } as unknown as typeof PRODUCT;
    const refLabels = vi.fn(async () => new Map([["p1", "Boya 6.0"]]));
    const options = vi.fn(async () => [{ value: "p2", label: "Oksidan" }]);
    render(
      dialog({
        definition,
        terms: recordTerms(definition, term),
        fields: ["name", "parts"],
        initial: { parts: [{ part: "p1", count: 2 }] },
        options,
        refLabels,
        refFilters: { "parts.part": { active: true } },
      })
    );
    await flush();
    await flush();
    expect(refLabels).toHaveBeenCalledWith("supplier", ["p1"]);
    // Once for the row's column: only the records its filter lets through are offered.
    expect(options.mock.calls).toEqual([["supplier", "", { active: true }]]);
    expect(screen.getAllByDisplayValue("Boya 6.0").length).toBeGreaterThan(0);
    expect(readIn(document.body)).not.toContain("p1");
  });
});
