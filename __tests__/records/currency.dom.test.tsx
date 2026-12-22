import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { defineRecord } from "@handijitcom/engine-kit";
import type { FieldDef } from "@handijitcom/engine-kit";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider } from "../../lib/react";
import {
  displayValue,
  RECORD_TEXTS,
  RecordForm,
  RecordFormDialog,
  recordTerms,
} from "../../lib/records";
import {
  fieldProblem,
  formatNumber,
  withValue,
} from "../../lib/records/fields/values";
import { createProducts } from "./support/products";

/* Guard: an account in dollars or in fine gold read "TL" beside its amounts. */

const TILL = defineRecord({
  id: "till",
  module: "treasury",
  class: "main",
  terms: { one: "till", many: "tills" },
  fields: {
    name: { kind: "text", label: "Hesap adı", required: true },
    currency: {
      kind: "choice",
      label: "Para birimi",
      required: true,
      default: "TRY",
      options: [
        { value: "TRY", label: "Türk lirası" },
        { value: "USD", label: "Dolar" },
        { value: "HAS-G", label: "Has altın" },
      ],
    },
    opening: {
      kind: "number",
      label: "Açılış bakiyesi",
      scale: "kurus",
      currency: { field: "currency" },
    },
    limit: { kind: "number", label: "Limit", scale: "kurus", currency: "EUR" },
    rate: { kind: "number", label: "Kur", scale: "rate6" },
  },
  title: "name",
  list: {
    columns: [{ field: "name" }, { field: "opening" }],
    defaultSort: { field: "name", direction: "asc" },
  },
});
const TERMS = recordTerms(TILL, (key: string) => key);
const amount = (more: object): FieldDef =>
  ({ kind: "number", label: "Tutar", scale: "kurus", ...more }) as FieldDef;
const show = (field: FieldDef, value: number): string =>
  displayValue(field, value, RECORD_TEXTS.values, (text) => String(text));

const boxOf = (label: RegExp): HTMLInputElement =>
  screen.getByLabelText<HTMLInputElement>(label);
const besideOf = (label: RegExp): string =>
  boxOf(label).parentElement?.textContent ?? "";

describe("the currency of an amount", () => {
  test("is written beside the number", () => {
    expect(show(amount({}), 4_850)).toBe("48,50 TL");
    expect(show(amount({ currency: "USD" }), 4_850)).toBe("48,50 USD");
    expect(show(amount({ currency: "HAS-G" }), 48_500)).toBe("48,500 g has");
    expect(show(amount({ scale: "price4", currency: "USD" }), 125_000)).toBe(
      "12,50 USD"
    );
    expect(show(amount({ scale: "qty4", currency: "HAS-G" }), 485_000)).toBe(
      "48,5 g has"
    );
    expect(formatNumber("qty4", 485_000)).toBe("48,5");
  });

  test("is in the sentence of a bound", () => {
    expect(
      fieldProblem(
        amount({ currency: "USD", max: 1_000 }),
        "Tutar",
        1_001,
        RECORD_TEXTS.validation
      )
    ).toBe(RECORD_TEXTS.validation.tooLarge("Tutar", "10,00 USD"));
  });

  test("keeps what was typed when it changes", () => {
    const typed = { currency: "USD", opening: 1_050, rate: 1, limit: 5 };
    const gold = withValue(TILL, typed, "currency", "HAS-G");
    expect(gold).toEqual({ ...typed, currency: "HAS-G", opening: 10_500 });
    expect(withValue(TILL, gold, "currency", "TRY").opening).toBe(1_050);
    // None chosen, and a code nobody knows: the field's default.
    expect(withValue(TILL, gold, "currency", null).opening).toBe(1_050);
    expect(withValue(TILL, gold, "currency", "TL").opening).toBe(1_050);
    expect(withValue(TILL, { currency: "USD" }, "currency", "HAS-G")).toEqual({
      currency: "HAS-G",
    });
  });

  test("follows the choice in the dialog", async () => {
    const { client } = createProducts();
    render(
      <AppKitProvider>
        <RecordFormDialog
          isOpen
          onClose={vi.fn()}
          definition={TILL}
          terms={TERMS}
          client={client}
          row={null}
          initial={{ currency: "USD", opening: 1_050 }}
          title="Yeni hesap"
          submitLabel="Ekle"
          onSaved={vi.fn()}
        />
      </AppKitProvider>
    );
    expect(besideOf(/Açılış bakiyesi/)).toContain("USD");
    expect(besideOf(/Limit/)).toContain("EUR");
    expect(besideOf(/Kur/)).not.toMatch(/TL|USD/);
    fireEvent.click(screen.getByLabelText(/Para birimi/));
    fireEvent.click(await screen.findByText("Has altın"));
    await waitFor(() => expect(besideOf(/Açılış bakiyesi/)).toContain("g has"));
    expect(boxOf(/Açılış bakiyesi/).value).toBe("10,50");
  });

  test("is the open record's in the form, read-only too", () => {
    const row = {
      id: "a",
      version: 1,
      created_at: "",
      updated_at: "",
      deleted_at: null,
      name: "Dolar",
      currency: "USD",
      opening: 1_050,
      limit: null,
      rate: null,
    };
    const form = (isReadOnly: boolean) => (
      <AppKitProvider>
        <RecordForm
          definition={TILL}
          terms={TERMS}
          client={createProducts().client}
          row={row}
          isReadOnly={isReadOnly}
          onSaved={vi.fn()}
        />
      </AppKitProvider>
    );
    const { rerender } = render(form(false));
    expect(besideOf(/Açılış bakiyesi/)).toContain("USD");
    rerender(form(true));
    expect(screen.getByTestId("field-opening").textContent).toBe("10,50 USD");
  });
});
