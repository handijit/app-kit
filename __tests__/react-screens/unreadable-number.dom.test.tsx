import { MoneyInput, ToastHub } from "@handijitcom/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { AppKitProvider, NewRecordPage, SettingsPage } from "../../lib/react";
import { RecordForm, recordTerms } from "../../lib/records";
import { createProducts, PRODUCT, term } from "../records/support/products";

/*
 * Guard: a number field keeps "12,5,5" as typed and gives null for it. Every form of this package
 * says so and keeps the form open; saved, it would be an empty field nobody left empty.
 */
const SENTENCE = "Bu değer okunamadı; yeniden yazın.";
const run = vi.fn();

const Amount = (): ReactElement => {
  const [value, setValue] = useState<number | null>(null);
  return (
    <MoneyInput
      aria-label="Tutar"
      value={value}
      onChange={setValue}
      minorDigits={2}
    />
  );
};

const type = (field: HTMLElement, text: string): void => {
  fireEvent.change(field, { target: { value: text } });
};

const renderInProgram = (ui: ReactElement): void => {
  render(
    <AppKitProvider>
      {ui}
      <ToastHub placement="bottom-end" />
    </AppKitProvider>
  );
};

describe("a number that cannot be read", () => {
  beforeEach(() => run.mockClear());

  test("should keep a new record page open until it is put right", async () => {
    renderInProgram(
      <NewRecordPage title="Yeni satış" saveLabel="Kaydet" onSave={run}>
        <Amount />
      </NewRecordPage>
    );
    const field = screen.getByRole("textbox", { name: "Tutar" });
    type(field, "12,5,5");
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(document.activeElement).toBe(field);
    type(field, "12,5");
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
  });

  test("should keep a settings section unsaved, by its button and by Enter", async () => {
    renderInProgram(
      <SettingsPage
        current="company"
        onSelect={vi.fn()}
        sections={[
          {
            id: "company",
            label: "Firma",
            content: <Amount />,
            isDirty: true,
            onSave: run,
          },
        ]}
      />
    );
    const field = screen.getByRole("textbox", { name: "Tutar" });
    type(field, "-5");
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect((await screen.findAllByText(SENTENCE)).length).toBeGreaterThan(0);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(run).not.toHaveBeenCalled();
    type(field, "5");
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
  });

  test("should keep a record form unsaved", async () => {
    const { client } = createProducts();
    const save = vi.spyOn(client, "save");
    const { container } = render(
      <AppKitProvider>
        <RecordForm
          definition={PRODUCT}
          terms={recordTerms(PRODUCT, term)}
          client={client}
          row={null}
          onSaved={run}
        />
      </AppKitProvider>
    );
    type(
      container.querySelector("input[inputmode='decimal']") as HTMLElement,
      "1,2,3"
    );
    fireEvent.submit(container.querySelector("form") as HTMLFormElement);
    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });
});
