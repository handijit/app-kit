import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  CollectDialog,
  DebtorsTable,
  DuplicateNotice,
  PaymentLines,
} from "../../lib/react";
import type {
  DebtorRow,
  PaymentLinesProps,
  PaymentMethodOption,
  PaymentRow,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi as renderPlain } from "./ui";

/** In the page's landmark, as a program draws it. */
const renderUi = (ui: ReactElement): ReturnType<typeof renderPlain> => {
  const drawn = renderPlain(<main>{ui}</main>);
  return {
    ...drawn,
    rerender: (next) => drawn.rerender(<main>{next as ReactElement}</main>),
  };
};

const BANKS = [
  { id: "b1", name: "Ziraat" },
  { id: "b2", name: "Garanti" },
];

const pay = async (dialog: HTMLElement): Promise<void> =>
  act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Tahsil et" }));
  });

describe("CollectDialog's bank and own ways to pay (7.2)", () => {
  test("should ask which bank a transfer goes to", async () => {
    const onCollect = vi.fn();
    renderUi(
      <CollectDialog
        isOpen
        onClose={vi.fn()}
        suggested={5000}
        banks={BANKS}
        onCollect={onCollect}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByText("Banka")).toBeNull();
    fireEvent.click(within(dialog).getByRole("radio", { name: "Havale" }));
    await pay(dialog);
    expect(
      within(dialog).getByText("Paranın geldiği bankayı seçin.")
    ).toBeTruthy();
    expect(onCollect).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
    const garanti = within(dialog).getByText("Garanti");
    fireEvent.click(garanti);
    // Pressed again it stays chosen.
    fireEvent.click(garanti);
    await pay(dialog);
    expect(onCollect).toHaveBeenCalledWith({
      amount: 5000,
      method: "transfer",
      bank: "b2",
    });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Nakit" }));
    await pay(dialog);
    expect(onCollect).toHaveBeenLastCalledWith({
      amount: 5000,
      method: "cash",
    });
  });

  test("should take the only bank without asking", async () => {
    const onCollect = vi.fn();
    renderUi(
      <CollectDialog
        isOpen
        onClose={vi.fn()}
        suggested={5000}
        methods={["transfer", "cash"]}
        banks={BANKS.slice(0, 1)}
        onCollect={onCollect}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByText("Banka")).toBeNull();
    await pay(dialog);
    expect(onCollect).toHaveBeenCalledWith({
      amount: 5000,
      method: "transfer",
      bank: "b1",
    });
  });

  const own = (count: number): PaymentMethodOption[] => [
    { value: "cheque", label: "Çek", needsBank: true },
    ...Array.from({ length: count - 1 }, (_, index) => ({
      value: `own-${String(index)}`,
      label: `Yemek kartı ${String(index)}`,
    })),
  ];

  test("should offer a program's own ways: five as chips, many as a list", async () => {
    const onCollect = vi.fn();
    const props = {
      isOpen: true,
      onClose: vi.fn(),
      suggested: 100,
      banks: BANKS.slice(0, 1),
      onCollect,
    };
    const { unmount } = renderUi(
      <CollectDialog<string> {...props} methods={own(5)} />
    );
    fireEvent.click(screen.getByText("Yemek kartı 2"));
    await pay(screen.getByRole("dialog"));
    expect(onCollect).toHaveBeenLastCalledWith({
      amount: 100,
      method: "own-2",
    });
    unmount();
    renderUi(
      <CollectDialog<string> {...props} methods={[...own(8), "Takas"]} />
    );
    const dialog = screen.getByRole("dialog");
    await pay(dialog);
    expect(onCollect).toHaveBeenLastCalledWith({
      amount: 100,
      method: "cheque",
      bank: "b1",
    });
    fireEvent.click(
      within(dialog).getByRole("combobox", { name: /Ödeme türü/ })
    );
    expect(screen.getByRole("option", { name: "Takas" })).toBeTruthy();
  });
});

const Payments = ({
  onLines,
  initial = [],
  ...props
}: Partial<PaymentLinesProps<string>> & {
  initial?: PaymentRow<string>[];
  onLines?: (lines: readonly PaymentRow<string>[]) => void;
}): ReactElement => {
  const [lines, setLines] = useState<readonly PaymentRow<string>[]>(initial);
  return (
    <PaymentLines<string>
      total={100_000}
      testId="payments"
      {...props}
      lines={lines}
      onChange={(next) => {
        onLines?.(next);
        setLines(next);
      }}
    />
  );
};

const type = (line: number, value: string): void => {
  const input = screen.getByRole("textbox", {
    name: `${String(line)}. ödemenin tutarı`,
  });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const choose = (name: string, option: string): void => {
  fireEvent.click(screen.getByRole("combobox", { name: new RegExp(name) }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};
const add = (): HTMLElement =>
  screen.getByRole("button", { name: /Ödeme ekle/ });

describe("PaymentLines", () => {
  test("should add what remains, line by line, until nothing does", async () => {
    const onLines = vi.fn();
    renderUi(<Payments onLines={onLines} banks={BANKS} />);
    const totals = () => screen.getByTestId("payments").textContent;
    expect(totals()).toContain("Kalan1.000,00 TL");
    fireEvent.click(add());
    expect(onLines.mock.lastCall?.[0]).toMatchObject([
      { method: "cash", amount: 100_000 },
    ]);
    expect(add().getAttribute("aria-disabled")).toBe("true");
    type(1, "400");
    expect(totals()).toContain("Kalan600,00 TL");
    fireEvent.click(add());
    choose("2. ödemenin şekli", "Havale");
    expect(onLines.mock.lastCall?.[0][1]).toMatchObject({
      method: "transfer",
      amount: 60_000,
      bank: null,
    });
    choose("2. ödemenin bankası", "Garanti");
    expect(onLines.mock.lastCall?.[0][1]).toMatchObject({ bank: "b2" });
    expect(await violationsInBothThemes()).toEqual([]);
    choose("2. ödemenin şekli", "Kart");
    expect(onLines.mock.lastCall?.[0][1]).not.toHaveProperty("bank");
    fireEvent.click(screen.getByRole("button", { name: "1. ödemeyi kaldır" }));
    expect(onLines.mock.lastCall?.[0]).toHaveLength(1);
    // The freed place's id is not given twice.
    fireEvent.click(add());
    const ids = (onLines.mock.lastCall?.[0] as { id: string }[]).map(
      (line) => line.id
    );
    expect(new Set(ids).size).toBe(2);
  });

  test("should give change out of cash only, and say what is over otherwise", () => {
    renderUi(
      <Payments
        initial={[{ id: "a", method: "cash", amount: 120_000 }]}
        banks={BANKS.slice(0, 1)}
      />
    );
    const totals = () => screen.getByTestId("payments").textContent;
    expect(totals()).toContain("Para üstü200,00 TL");
    expect(screen.queryByRole("alert")).toBeNull();
    choose("1. ödemenin şekli", "Havale");
    expect(screen.getByRole("alert").textContent).toBe(
      "Ödemeler toplamı 200,00 TL aşıyor. Tutarı düzeltin; para üstü yalnız nakitten verilir."
    );
    // The only bank is taken.
    expect(
      screen.getByRole("combobox", { name: /ödemenin bankası/ }).textContent
    ).toContain("Ziraat");
  });

  test("should draw a way's own detail under its line, and ask no bank without banks", () => {
    const onLines = vi.fn();
    renderUi(
      <Payments
        onLines={onLines}
        initial={[
          { id: "a", method: "cheque", amount: 50_000 },
          { id: "b", method: "gone", amount: null },
        ]}
        methods={[{ value: "cheque", label: "Çek", needsBank: true }, "cash"]}
        detail={(line, change) =>
          line.method === "cheque" ? (
            <button type="button" onClick={() => change({ amount: 1 })}>
              Çeki gir
            </button>
          ) : null
        }
      />
    );
    expect(screen.queryByRole("combobox", { name: /banka/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Çeki gir" }));
    expect(onLines.mock.lastCall?.[0][0]).toMatchObject({ amount: 1 });
    expect(onLines.mock.lastCall?.[0][1]).toMatchObject({ amount: null });
  });
});

describe("DebtorsTable", () => {
  const ROWS: DebtorRow[] = [
    {
      account: "a1",
      name: "Ayşe Yılmaz",
      balance: 120_000,
      oldestOpenDate: "2026-11-01",
      dueDate: "2026-12-01",
      overdueDays: 21,
    },
    {
      account: "a2",
      name: "Mehmet Kaya",
      balance: 5_000,
      oldestOpenDate: null,
      dueDate: null,
      overdueDays: 0,
      currency: "USD",
    },
  ];

  test("should say who owes, how much with its unit and how late", async () => {
    const onOpen = vi.fn();
    renderUi(<DebtorsTable rows={ROWS} onOpen={onOpen} testId="debtors" />);
    const [, first, second] = screen.getAllByRole("row");
    expect(first?.textContent).toBe(
      "Ayşe Yılmaz1.200,00 TL borçlu01.11.202601.12.202621 gün"
    );
    expect(second?.textContent).toBe("Mehmet Kaya50,00\u00a0USD borçlu–––");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(screen.getByText("Ayşe Yılmaz"));
    expect(onOpen).toHaveBeenLastCalledWith("a1");
    fireEvent.click(screen.getByText("50,00 USD borçlu"));
    expect(onOpen).toHaveBeenLastCalledWith("a2");
  });

  test("should mark in red only the late part of a debt", async () => {
    const [late] = ROWS as [DebtorRow];
    renderUi(
      <DebtorsTable
        onOpen={vi.fn()}
        rows={[
          { ...late, overdueAmount: 40_000 },
          { ...late, account: "a3", currency: "USD", overdueAmount: 120_000 },
        ]}
      />
    );
    const [, first, second] = screen.getAllByRole("row");
    expect(first?.textContent).toBe(
      "Ayşe Yılmaz1.200,00\u00a0TL borç gecikmiş 400,00 TL01.11.202601.12.202621 gün"
    );
    const toneOf = (text: string) =>
      screen.getByText(text).closest("[data-tone]")?.getAttribute("data-tone");
    expect(toneOf("gecikmiş 400,00 TL")).toBe("danger");
    expect(
      screen.getByText(/1\.200,00 TL borç/).closest('[data-tone="danger"]')
    ).toBeNull();
    expect(second?.textContent).toContain("1.200,00 USD borçlu");
    expect(toneOf("1.200,00 USD borçlu")).toBe("danger");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should tick rows, one and all, without opening them", async () => {
    const onOpen = vi.fn();
    const Table = (): ReactElement => {
      const [selected, onChange] = useState<ReadonlySet<string>>(new Set());
      return (
        <>
          <p data-testid="selected">{[...selected].join(",")}</p>
          <DebtorsTable
            rows={ROWS}
            onOpen={onOpen}
            selection={{ selected, onChange }}
          />
        </>
      );
    };
    renderUi(<Table />);
    const selected = () => screen.getByTestId("selected").textContent;
    const all = () =>
      screen.getByRole<HTMLInputElement>("checkbox", { name: "Tümünü seç" });
    const row = screen.getByRole("checkbox", {
      name: "Mehmet Kaya satırını seç",
    });
    fireEvent.click(row);
    expect(selected()).toBe("a2");
    expect(all().indeterminate).toBe(true);
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(row);
    expect(selected()).toBe("");
    fireEvent.click(all());
    expect(selected()).toBe("a1,a2");
    expect(all().checked).toBe(true);
    fireEvent.click(all());
    expect(selected()).toBe("");
    expect(onOpen).not.toHaveBeenCalled();
  });

  test("should say when nobody owes, and try again after a failure", () => {
    const onRetry = vi.fn();
    const { rerender } = renderUi(<DebtorsTable rows={[]} onOpen={vi.fn()} />);
    expect(screen.getByText("Borcu olan müşteri yok.")).toBeTruthy();
    rerender(
      <DebtorsTable
        rows={[]}
        onOpen={vi.fn()}
        label="Borçlu üyeler"
        emptyText="Borcu olan üye yok."
      />
    );
    expect(screen.getByText("Borcu olan üye yok.")).toBeTruthy();
    rerender(
      <DebtorsTable
        rows={[]}
        onOpen={vi.fn()}
        error="Liste okunamadı."
        onRetry={onRetry}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("DuplicateNotice", () => {
  test("should name the records found, each to be opened or taken", async () => {
    const onOpen = vi.fn();
    const onUse = vi.fn();
    const candidates = [
      { id: "c1", label: "Ayşe Yılmaz", detail: "0532 123 45 67" },
      { id: "c2", label: "Ayşe Y." },
    ];
    const { rerender } = renderUi(
      <DuplicateNotice
        candidates={candidates}
        onOpen={onOpen}
        onUse={onUse}
        testId="duplicates"
      />
    );
    const notice = screen.getByTestId("duplicates");
    expect(notice.textContent).toContain("Bu bilgilerle bir kayıt var");
    expect(notice.textContent).toContain("Ayşe Yılmaz0532 123 45 67");
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(within(notice).getByText("Ayşe Yılmaz"));
    expect(onOpen).toHaveBeenCalledWith("c1");
    fireEvent.click(
      screen.getByRole("button", { name: "Bunu kullan: Ayşe Y." })
    );
    expect(onUse).toHaveBeenCalledWith("c2");
    rerender(
      <DuplicateNotice
        candidates={candidates}
        onOpen={onOpen}
        title="Bu vergi numarası kayıtlı"
      />
    );
    expect(screen.getByText("Bu vergi numarası kayıtlı")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Bunu kullan/ })).toBeNull();
    rerender(<DuplicateNotice candidates={[]} onOpen={onOpen} />);
    expect(screen.queryByText("Bu bilgilerle bir kayıt var")).toBeNull();
  });

  // 7.15: taking the found record must not send the form it stands in (a merge cannot be undone).
  test("should take the found record without sending the form around it", () => {
    const onUse = vi.fn();
    const onSubmit = vi.fn();
    renderUi(
      <form
        aria-label="Kayıt"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <DuplicateNotice
          candidates={[{ id: "c1", label: "Ayşe Yılmaz" }]}
          onOpen={vi.fn()}
          onUse={onUse}
        />
      </form>
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Bunu kullan: Ayşe Yılmaz" })
    );
    expect(onUse).toHaveBeenCalledWith("c1");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
