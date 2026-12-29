import { asKurus, asPct2 } from "@handijitcom/decimal";
import { DataTable, Field } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { discountName, discountText, parseDiscount } from "../../lib/index";
import type { Discount, ReadOnlyNotice } from "../../lib/index";
import {
  AppKitProvider,
  ReadOnlyProvider,
  discountCell,
  DiscountField,
  useUnreadableCheck,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";

const amount = (kurus: number): Discount => ({ amount: asKurus(kurus) });
const share = (pct2: number): Discount => ({ rate: asPct2(pct2) });

describe("a discount as it is typed", () => {
  test.each([
    ["250", amount(250_00)],
    // Three digits after the comma are thousands, as in every amount.
    ["1,500", amount(1500_00)],
    ["1.500,50 TL", amount(1500_50)],
    ["%10", share(1000)],
    [" 10% ", share(1000)],
    ["% 12,5", share(1250)],
    ["%100", share(10_000)],
    ["", null],
    ["  ", null],
    ["0", null],
    ["%0", null],
  ])("%j", (text, value) => {
    expect(parseDiscount(text)).toEqual({ value });
  });

  test.each([
    ["on", "Tutar (250) ya da yüzde (%10) yazın."],
    ["%", "Tutar (250) ya da yüzde (%10) yazın."],
    ["-5", "İskonto eksi olamaz."],
    ["%-5", "İskonto eksi olamaz."],
    ["%101", "Yüzde en çok %100 olabilir."],
  ])("%j is refused in words", (text, error) => {
    expect(parseDiscount(text)).toEqual({ error });
  });

  test("it is written as it was said, and names its line on a document", () => {
    expect([null, undefined, amount(250_00), share(1000)].map(discountText))
      // The text goes back into the field as it is.
      .toEqual(["", "", "250,00", "%10"]);
    expect(parseDiscount(discountText(share(1250)))).toEqual({
      value: share(1250),
    });
    expect(
      [null, undefined, amount(250_00), share(1000)].map((each) =>
        discountName(each)
      )
    ).toEqual(["İskonto", "İskonto", "İskonto", "İskonto (%10)"]);
  });
});

const Form = ({
  onChange,
  isReadOnly = false,
}: {
  onChange: (discount: Discount | null) => void;
  isReadOnly?: boolean;
}): ReactElement => {
  const [value, setValue] = useState<Discount | null>(amount(100_00));
  const check = useUnreadableCheck();
  const [said, setSaid] = useState<string | null>(null);
  return (
    <main>
      <Field label="İskonto" hint="250 ya da %10">
        {(field) => (
          <DiscountField
            {...field}
            value={value}
            isReadOnly={isReadOnly}
            onChange={(next) => {
              setValue(next);
              onChange(next);
            }}
          />
        )}
      </Field>
      <button type="button" onClick={() => setValue(share(500))}>
        %5
      </button>
      <button type="button" onClick={() => setSaid(check(document))}>
        Kaydet
      </button>
      <output>{said}</output>
    </main>
  );
};

const input = (): HTMLInputElement =>
  screen.getByRole("textbox", { name: "İskonto" });
const type = (text: string): void => {
  fireEvent.change(input(), { target: { value: text } });
};

describe("DiscountField", () => {
  test("keeps what is typed, gives what it means, and reads whole at rest", () => {
    const onChange = vi.fn();
    render(
      <AppKitProvider>
        <Form onChange={onChange} />
      </AppKitProvider>
    );
    expect(input().value).toBe("100,00");
    fireEvent.focus(input());
    expect(input().selectionEnd).toBe(6);
    type("%");
    // Not said while it is being typed.
    expect(screen.queryByRole("alert")).toBeNull();
    type("%1");
    type("%10");
    expect(onChange.mock.calls).toEqual([[null], [share(100)], [share(1000)]]);
    type("250");
    expect(input().value).toBe("250");
    fireEvent.blur(input());
    expect(input().value).toBe("250,00");
    // A value from outside takes the place of what was typed.
    type("300");
    fireEvent.click(screen.getByRole("button", { name: "%5" }));
    expect(input().value).toBe("%5");
  });

  test("a text that is no discount stays, says why and holds the form", async () => {
    const onChange = vi.fn();
    render(
      <AppKitProvider>
        <Form onChange={onChange} />
      </AppKitProvider>
    );
    type("%150");
    fireEvent.blur(input());
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(input().value).toBe("%150");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    const problem = screen.getByRole("alert");
    expect(problem.textContent).toBe("Yüzde en çok %100 olabilir.");
    expect(input().getAttribute("aria-describedby")).toContain(problem.id);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(screen.getByRole("status").textContent).not.toBe("");
    type("%15");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("without a Field it carries its own name; read-only it only shows", () => {
    render(
      <AppKitProvider>
        <DiscountField
          label="İskonto"
          value={null}
          onChange={vi.fn()}
          isReadOnly
        />
      </AppKitProvider>
    );
    expect(input().readOnly).toBe(true);
    expect(input().value).toBe("");
  });
});

describe("discountCell", () => {
  type Job = { id: string; discount: Discount | null };
  const table = (
    onSave: (row: Job, discount: Discount | null) => string | null
  ): ReactElement => (
    <AppKitProvider>
      <DataTable<Job>
        label="İşler"
        rows={[{ id: "1", discount: share(1000) }]}
        getRowKey={({ id }) => id}
        columns={[
          {
            key: "discount",
            label: "İskonto",
            render: ({ discount }) => discountText(discount),
            edit: discountCell({ value: ({ discount }) => discount, onSave }),
          },
        ]}
      />
    </AppKitProvider>
  );
  const write = async (text: string): Promise<void> => {
    if (screen.queryByRole("textbox") === null)
      fireEvent.click(screen.getByText("%10"));
    const cell = screen.getByRole("textbox");
    fireEvent.change(cell, { target: { value: text } });
    await act(async () => {
      fireEvent.keyDown(cell, { key: "Enter" });
    });
  };

  test("is typed in its place; what cannot be one, or is past the total, is said there", async () => {
    const save = vi.fn((_: Job, discount: Discount | null) =>
      discount !== null && "amount" in discount && discount.amount > 1000_00
        ? "İskonto toplamdan (1.000,00 TL) büyük olamaz."
        : null
    );
    render(table(save));
    await write("%200");
    expect(document.body.textContent).toContain("Yüzde en çok %100 olabilir.");
    expect(save).not.toHaveBeenCalled();
    await write("1,500");
    expect(document.body.textContent).toContain("büyük olamaz");
    await write("250");
    expect(save.mock.calls.map(([, discount]) => discount)).toEqual([
      amount(1500_00),
      amount(250_00),
    ]);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  // Guard: every table's cells are closed from one place, whichever provider stands outside.
  test.each([
    [
      "inside the kit's provider",
      (cells: ReactElement, notice: ReadOnlyNotice | null) => (
        <AppKitProvider>
          <ReadOnlyProvider notice={notice}>{cells}</ReadOnlyProvider>
        </AppKitProvider>
      ),
    ],
    [
      "around it",
      (cells: ReactElement, notice: ReadOnlyNotice | null) => (
        <ReadOnlyProvider notice={notice}>
          <AppKitProvider>{cells}</AppKitProvider>
        </ReadOnlyProvider>
      ),
    ],
  ])(
    "is only read while the program is read-only, and says why: the notice %s",
    async (_, wrap) => {
      const save = vi.fn(() => null);
      const notice = {
        message: "Lisans süreniz doldu.",
        tooltip: "Lisans süreniz doldu; kayıtlar değiştirilemez.",
      };
      const cells = (
        <DataTable<Job>
          label="İşler"
          rows={[{ id: "1", discount: share(1000) }]}
          getRowKey={({ id }) => id}
          columns={[
            {
              key: "discount",
              label: "İskonto",
              render: ({ discount }) => discountText(discount),
              edit: discountCell({
                value: ({ discount }) => discount,
                onSave: save,
              }),
            },
          ]}
        />
      );
      const { rerender } = render(wrap(cells, notice));
      fireEvent.click(screen.getByText("%10"));
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.getByTitle(notice.tooltip).textContent).toBe("%10");
      rerender(wrap(cells, null));
      await write("250");
      expect(save).toHaveBeenCalledTimes(1);
    }
  );

  test("a new row is typed through `set`; a text that is no discount leaves it", () => {
    const edit = discountCell<Job>({
      value: ({ discount }) => discount,
      onSave: vi.fn(),
      set: (row, discount) => ({ ...row, discount }),
    });
    const onDraftChange = vi.fn();
    render(
      <AppKitProvider>
        {edit.draw({
          row: { id: "1", discount: null },
          render: () => null,
          label: "İskonto",
          headingId: "h",
          isTabStop: true,
          onDraftChange,
        })}
      </AppKitProvider>
    );
    const typeIn = (text: string): void => {
      if (screen.queryByRole("textbox") === null)
        fireEvent.click(
          document.querySelector("[data-ui-cell-stop]") as HTMLElement
        );
      const cell = screen.getByRole("textbox");
      fireEvent.change(cell, { target: { value: text } });
      fireEvent.keyDown(cell, { key: "Enter" });
    };
    typeIn("%5");
    expect(onDraftChange).toHaveBeenLastCalledWith({
      id: "1",
      discount: share(500),
    });
    typeIn("x");
    expect(onDraftChange).toHaveBeenLastCalledWith({ id: "1", discount: null });
  });
});
