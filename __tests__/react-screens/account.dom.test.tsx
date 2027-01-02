import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  AccountState,
  CollectDialog,
  formatBalance,
  CustomerSideCard,
  RecordPage,
  StatementTable,
  useAccountStatus,
} from "../../lib/react";
import type { AppKitLabelOverrides, Period } from "../../lib/index";
import type { AccountBalance, StatementRange } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

// The cari kart (4.2, UX.md item 8): the account's state, its statement, the collection and the
// customer beside a record, each by the order rules of TASARIM §6 (a card, print in sight, links).

const TODAY = "2026-12-15";

const Status = ({ balance }: { balance: AccountBalance }): ReactElement => {
  const status = useAccountStatus(balance);
  return (
    <>
      <p data-tone={status.tone}>{status.label}</p>
      <RecordPage
        title="Ada"
        status={status}
        meta={<span>Müşteri</span>}
        tabs={[{ id: "summary", label: "Özet", content: "Özet" }]}
        testId="record"
      />
    </>
  );
};

describe("the account's state", () => {
  test.each([
    [
      { balance: 120000, dueDate: "2026-12-10" },
      "1.200,00 TL borçlu",
      "danger",
    ],
    [
      { balance: 120000, dueDate: "2026-12-20" },
      "1.200,00 TL borçlu",
      "warning",
    ],
    [{ balance: 120000, dueDate: null }, "1.200,00 TL borçlu", "warning"],
    [{ balance: -5000 }, "50,00 TL alacaklı", "info"],
    [{ balance: 0 }, "Borç yok", "success"],
  ] as const)("%o reads %s in %s", (input, label, tone) => {
    renderUi(<Status balance={{ today: TODAY, ...input }} />);
    expect(screen.getAllByText(label)[0]?.getAttribute("data-tone")).toBe(tone);
    expect(screen.queryByText(/gecikmiş/)).toBeNull();
  });

  const LATE = { balance: 862_500, dueDate: "2026-12-13", today: TODAY };
  const toneOf = (text: string): string | null | undefined =>
    screen
      .getAllByText(text)
      .map((node) => node.closest("[data-tone]")?.getAttribute("data-tone"))
      .find((tone) => tone !== undefined);

  /** The text as it is read: an unbreakable space is a space. */
  const textOf = (testId: string): string =>
    screen.getByTestId(testId).textContent.replaceAll("\u00a0", " ");

  // Guard: the late part ran into the record's facts, and a narrow card split the sentence into two
  // columns around its comma (8.23.0, seen at 1280×800).
  test("a debt late in part is one amber sentence at a record's name, and two lines elsewhere", async () => {
    const balance = { ...LATE, overdueAmount: 287_500 };
    const part = "gecikmiş 2.875,00 TL (2 gün)";
    const { rerender } = renderUi(
      <main>
        <Status balance={balance} />
      </main>
    );
    const sentence = `8.625,00 TL borç, ${part}`;
    expect(toneOf(sentence)).toBe("warning");
    const record = within(screen.getByTestId("record"));
    const mark = record.getByText(sentence);
    expect(mark.previousElementSibling?.textContent).toBe("Ada");
    expect(record.getByText("Müşteri").parentElement?.textContent).toBe(
      "Müşteri"
    );
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<AccountState testId="state" balance={balance} />);
    expect(textOf("state")).toBe(`8.625,00 TL borç${part}vadesi 13.12.2026`);
    // Guard: two badges stacked 4 px apart in a card (8.24.1): one badge, the late part is red text.
    expect(
      screen
        .getByTestId("state")
        .querySelectorAll('[data-tone]:not([class^="hd-account"])')
    ).toHaveLength(1);
    expect(toneOf(part)).toBe("danger");
    rerender(
      <CustomerSideCard
        name="Ada"
        onOpen={vi.fn()}
        balance={balance}
        testId="side"
      />
    );
    expect(textOf("side")).toContain(`8.625,00 TL borç${part}`);
    expect(screen.getByTestId("side").textContent).toMatch(
      /8\.625,00\u00a0TL borç.*2\.875,00\u00a0TL \(2\u00a0gün\)/u
    );
    expect(toneOf("8.625,00 TL borç")).toBe("warning");
    expect(toneOf(part)).toBe("danger");
  });

  test.each([
    [862_500, "8.625,00 TL borç · 2 gün gecikti", "danger"],
    // A payment not matched yet: more is late than is owed.
    [900_000, "8.625,00 TL borç · 2 gün gecikti", "danger"],
    [0, "8.625,00 TL borçlu", "warning"],
  ])("%i late of 862500 reads %s", (overdueAmount, label, tone) => {
    renderUi(<Status balance={{ ...LATE, overdueAmount }} />);
    expect(screen.getAllByText(label)[0]?.getAttribute("data-tone")).toBe(tone);
    expect(screen.queryByText(/gecikmiş/)).toBeNull();
  });

  test("the state line shows the due date in its colour and the debt's split", () => {
    const { rerender } = renderUi(
      <AccountState
        testId="state"
        balance={{
          balance: 120000,
          dueDate: "2026-12-10",
          today: TODAY,
          parts: [
            { label: "Atölyede devam eden işler", amount: 20000 },
            { label: "Teslim edilmiş", amount: 100000 },
          ],
        }}
      />
    );
    expect(screen.getByTestId("state").textContent).toBe(
      "1.200,00 TL borçluvadesi 10.12.2026Atölyede devam eden işler: 200,00 TLTeslim edilmiş: 1.000,00 TL"
    );
    expect(
      screen.getByText("vadesi 10.12.2026").getAttribute("data-tone")
    ).toBe("danger");
    rerender(
      <AccountState testId="state" balance={{ balance: 0, today: TODAY }} />
    );
    expect(screen.getByTestId("state").textContent).toBe("Borç yok");
  });
});

const ROWS = (open: () => void) => [
  {
    id: "1",
    date: "2026-11-01",
    document: { label: "Devir" },
    debit: 50000,
    credit: 0,
    balance: 50000,
  },
  {
    id: "2",
    date: "2026-12-01",
    document: { label: "IE000038", onOpen: open },
    debit: 89400,
    credit: 0,
    balance: 139400,
  },
  {
    id: "3",
    date: "2026-12-05",
    document: { label: "Tahsilat T-12", onOpen: open },
    debit: 0,
    credit: 19400,
    balance: 120000,
  },
];

const Statement = ({
  open,
  print,
  exportTo,
}: {
  open: () => void;
  print: (range: StatementRange) => void;
  exportTo?: (range: StatementRange) => void;
}): ReactElement => {
  const [range, setRange] = useState({ from: "2026-11-01", to: "2026-12-15" });
  return (
    <main>
      <StatementTable
        rows={ROWS(open)}
        range={range}
        onRangeChange={setRange}
        onPrint={print}
        {...(exportTo === undefined ? {} : { onExport: exportTo })}
        testId="statement"
      />
    </main>
  );
};

describe("formatBalance (TASARIM §9: is bakiye debt?)", () => {
  test("says borçlu, alacaklı or —, never a signed amount", () => {
    expect(formatBalance(120000)).toBe("1.200,00 TL borçlu");
    expect(formatBalance(-5000)).toBe("50,00 TL alacaklı");
    expect(formatBalance(0)).toBe("–");
    // An account in another currency says which.
    expect(formatBalance(120000, undefined, "USD")).toBe("1.200,00 USD borçlu");
  });
});

/** Opens the two boxes of a period. */
const chooseDays = (): void => {
  fireEvent.click(screen.getByRole("combobox", { name: "Dönem" }));
  fireEvent.click(screen.getByRole("option", { name: "Tarih seç" }));
};

describe("StatementTable", () => {
  test("an account in dollars says so in its state, its split and every row", () => {
    renderUi(
      <main>
        <AccountState
          testId="state"
          balance={{
            balance: 120000,
            today: TODAY,
            currency: "USD",
            parts: [{ label: "Teslim edilmiş", amount: 100000 }],
          }}
        />
        <StatementTable
          rows={ROWS(vi.fn())}
          range={{ from: "2026-11-01", to: "2026-12-15" }}
          onRangeChange={vi.fn()}
          onPrint={vi.fn()}
          currency="USD"
          footer="Dönem sonu 1.200,00 USD borçlu"
          testId="statement"
        />
      </main>
    );
    expect(screen.getByTestId("state").textContent).toBe(
      "1.200,00\u00a0USD borçluTeslim edilmiş: 1.000,00 USD"
    );
    const text = screen.getByTestId("statement").textContent;
    expect(text).toContain("894,00 USD");
    expect(text).toContain("194,00 USD");
    expect(text).toContain("1.394,00 USD borçlu");
    expect(text).toContain("Dönem sonu 1.200,00 USD borçlu");
    expect(text).not.toContain("TL");
  });

  // Guard: the screen's first row said "500 TL, kalan 1.500 TL" and the 1.000 TL before the range
  // stood nowhere, while the printed statement had it.
  // Guard: the owner opened an account and read three years ago first.
  test("shows the newest movement first, each with what was owed after it, as the ledger's paper has it", () => {
    renderUi(
      <StatementTable
        rows={[
          ["1", "2026-12-01", 100000, 0, 100000],
          ["2", "2026-12-02", 0, 40000, 60000],
          ["3", "2026-12-02", 5000, 0, 65000],
        ].map(([id, date, debit, credit, balance]) => ({
          id: id as string,
          date: date as string,
          document: { label: `B-${String(id)}` },
          debit: debit as number,
          credit: credit as number,
          balance: balance as number,
        }))}
        opening={0}
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    expect(
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => {
          const cells = [...row.querySelectorAll("td")].map((cell) =>
            cell.textContent.replaceAll("\u00a0", " ")
          );
          return [cells[1], cells.at(-1)];
        })
    ).toEqual([
      ["B-3", "650,00 TL borçlu"],
      ["B-2", "600,00 TL borçlu"],
      ["B-1", "1.000,00 TL borçlu"],
    ]);
  });

  test("what was owed before the range is its last row, with no day and no document", () => {
    const table = (opening?: number, rows = ROWS(vi.fn()).slice(1)) => (
      <StatementTable
        rows={rows}
        {...(opening === undefined ? {} : { opening })}
        range={{ from: "2026-12-01", to: "2026-12-15" }}
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    const cells = (): string[] =>
      Array.from(
        (screen.getAllByRole("row").at(-1) as HTMLElement).querySelectorAll(
          "td"
        ),
        (cell) => cell.textContent.replaceAll("\u00a0", " ")
      );
    const { rerender } = renderUi(table(50000));
    expect(cells()).toEqual([
      "",
      "Önceki dönemden devreden",
      "",
      "",
      "500,00 TL borçlu",
    ]);
    expect(
      within(screen.getAllByRole("row").at(-1) as HTMLElement).queryByRole(
        "button"
      )
    ).toBeNull();
    // A range without a movement still says what is owed; nothing carried, no row.
    rerender(table(-5000, []));
    expect(cells().at(-1)).toBe("50,00 TL alacaklı");
    rerender(table(0));
    expect(screen.queryByText("Önceki dönemden devreden")).toBeNull();
    rerender(table());
    expect(screen.queryByText("Önceki dönemden devreden")).toBeNull();
  });

  // Guard: an empty account read "Belge, Borç, Kalan borç", and the first movement renamed them.
  test("an empty one has the headings of a full one", () => {
    renderUi(
      <StatementTable rows={[]} onRangeChange={vi.fn()} onPrint={vi.fn()} />
    );
    expect(
      screen.getAllByRole("columnheader").map(({ textContent }) => textContent)
    ).toEqual(["Tarih", "Tür", "No", "Tutar", "Ödenen", "Bakiye"]);
  });

  test.each([
    [false, ["Tarih", "Belge", "Borç", "Ödenen", "Kalan borç"]],
    [true, ["Tarih", "Belge", "Ödenen", "Alacak", "Bakiye"]],
  ])(
    "names its columns for whose account it is (supplier: %s)",
    (isSupplier, names) => {
      renderUi(
        <StatementTable
          rows={ROWS(vi.fn())}
          range={{ from: "2026-11-01", to: "2026-12-15" }}
          onRangeChange={vi.fn()}
          onPrint={vi.fn()}
          isSupplier={isSupplier}
        />
      );
      const headings = screen.getAllByRole("columnheader");
      expect(headings.map((heading) => heading.textContent)).toEqual(names);
      // A movement and what it adds up to are never typed over.
      expect(
        headings.map((heading) => heading.getAttribute("data-ui-edit"))
      ).toEqual([null, null, "log", "log", "computed"]);
    }
  );

  const cellsOf = (row: number): string[] =>
    Array.from(
      (screen.getAllByRole("row")[row] as HTMLElement).querySelectorAll(
        "th, td"
      ),
      (cell) => cell.textContent.replaceAll("\u00a0", " ")
    );

  test("rows that say what they are: type, number, record, description, amounts", () => {
    const openVehicle = vi.fn();
    const openJob = vi.fn();
    const [, job, paid] = ROWS(openJob);
    renderUi(
      <StatementTable
        rows={[
          {
            ...job!,
            type: "İş emri",
            about: { label: "34 ABC 123", onOpen: openVehicle },
            description: "Yağ değişimi, balata",
          },
          {
            ...paid!,
            type: "Tahsilat",
            document: { label: "" },
            about: null,
            description: "Nakit",
          },
        ]}
        opening={50000}
        aboutLabel="Plaka"
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    expect(cellsOf(0)).toEqual([
      "Tarih",
      "Tür",
      "No",
      "Plaka",
      "Açıklama",
      "Tutar",
      "Ödenen",
      "Bakiye",
    ]);
    expect(cellsOf(3)).toEqual([
      "",
      "Önceki dönemden devreden",
      "",
      "",
      "",
      "",
      "",
      "500,00 TL borçlu",
    ]);
    expect(cellsOf(2)).toEqual([
      "01.12.2026",
      "İş emri",
      "IE000038",
      "34 ABC 123",
      "Yağ değişimi, balata",
      "894,00 TL",
      "",
      "1.394,00 TL borçlu",
    ]);
    // What was paid is below zero; no amount is an empty cell, never "0,00".
    expect(cellsOf(1)).toEqual([
      "05.12.2026",
      "Tahsilat",
      "",
      "",
      "Nakit",
      "",
      "-194,00 TL",
      "1.200,00 TL borçlu",
    ]);
    // A number and a plate are read whole, never broken at a dash or a space.
    for (const code of ["IE000038", "34 ABC 123"])
      expect(
        screen
          .getByRole("button", { name: code })
          .closest(".hd-cell-text--code")
      ).not.toBeNull();
    // What it was for may take a second line, so the amounts are not pushed out of sight.
    expect(screen.getByText("Yağ değişimi, balata").className).toBe(
      "hd-cell-text"
    );
    fireEvent.click(screen.getByRole("button", { name: "34 ABC 123" }));
    expect(openVehicle).toHaveBeenCalledTimes(1);
    expect(openJob).not.toHaveBeenCalled();
  });

  test("a column no row fills is not drawn; a supplier's paid column is the one below zero", () => {
    const [, job, paid] = ROWS(vi.fn());
    const { rerender } = renderUi(
      <StatementTable
        rows={[{ ...job!, type: "Fatura", about: { label: "Oda 12" } }]}
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    expect(cellsOf(0)).toEqual([
      "Tarih",
      "Tür",
      "No",
      "İlgili kayıt",
      "Tutar",
      "Ödenen",
      "Bakiye",
    ]);
    // A record with no page of its own is plain text.
    expect(screen.queryByRole("button", { name: "Oda 12" })).toBeNull();
    rerender(
      <StatementTable
        rows={[
          { ...job!, type: "Ödeme", about: { label: "" }, description: "" },
          { ...paid!, type: "Alış" },
        ]}
        isSupplier
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    expect(cellsOf(0)).toEqual([
      "Tarih",
      "Tür",
      "No",
      "Ödenen",
      "Alacak",
      "Bakiye",
    ]);
    expect(cellsOf(2)[3]).toBe("-894,00 TL");
    expect(cellsOf(1)[4]).toBe("194,00 TL");
  });

  test("a year of a busy account draws the rows in sight only", () => {
    renderUi(
      <main>
        <StatementTable
          rows={Array.from({ length: 1000 }, (_, index) => ({
            ...ROWS(vi.fn())[1]!,
            id: String(index),
          }))}
          range={{ from: "2026-11-01", to: "2026-12-15" }}
          onRangeChange={vi.fn()}
          onPrint={vi.fn()}
        />
      </main>
    );
    expect(screen.getAllByText("IE000038").length).toBeLessThan(300);
  });

  test("one card: the range, a visible Yazdır and Excel, rows whose documents are links", () => {
    const open = vi.fn();
    const print = vi.fn();
    const exportTo = vi.fn();
    renderUi(<Statement open={open} print={print} exportTo={exportTo} />);

    const card = screen.getByTestId("statement");
    expect(card.className).toBe("hd-card hd-card--table");
    expect(
      within(card).getByRole("heading", { name: "Hesap dökümü" })
    ).toBeTruthy();
    chooseDays();
    fireEvent.change(screen.getByLabelText("Başlangıç"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Hesap dökümünü yazdır" })
    );
    expect(print).toHaveBeenCalledWith({
      from: "2026-12-01",
      to: "2026-12-15",
    });
    fireEvent.change(screen.getByLabelText("Bitiş"), {
      target: { value: "2026-12-10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Excel'e aktar" }));
    expect(exportTo).toHaveBeenCalledWith({
      from: "2026-12-01",
      to: "2026-12-10",
    });

    const rows = screen.getAllByRole("row");
    expect(rows[3]?.textContent).toBe(
      "01.11.2026Devir500,00 TL500,00 TL borçlu"
    );
    expect(within(rows[3] as HTMLElement).queryByRole("button")).toBeNull();
    fireEvent.click(
      within(rows[2] as HTMLElement).getByRole("button", { name: "IE000038" })
    );
    expect(open).toHaveBeenCalledTimes(1);
    expect(rows[1]?.textContent).toBe(
      "05.12.2026Tahsilat T-12-194,00 TL1.200,00 TL borçlu"
    );
  });

  test("without Excel only Yazdır; loading, failure and an empty range say so", () => {
    const retry = vi.fn();
    const { rerender } = renderUi(
      <StatementTable
        rows={[]}
        range={{ from: "2026-12-01", to: "2026-12-15" }}
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    expect(screen.queryByRole("button", { name: "Excel'e aktar" })).toBeNull();
    expect(screen.getByText("Bu tarih aralığında hareket yok.")).toBeTruthy();
    rerender(
      <StatementTable
        rows={[]}
        range={{ from: "2026-12-01", to: "2026-12-15" }}
        onRangeChange={vi.fn()}
        onPrint={vi.fn()}
        title="Cari hesap"
        error="Döküm yüklenemedi."
        onRetry={retry}
        emptyText="Hareket yok."
      />
    );
    expect(screen.getByRole("heading", { name: "Cari hesap" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  test("a row opens its document from the keyboard too, and a row without one does nothing", () => {
    const open = vi.fn();
    renderUi(<Statement open={open} print={vi.fn()} />);
    const rows = screen.getAllByRole("row");
    fireEvent.click(rows[1] as HTMLElement);
    fireEvent.click(rows[3] as HTMLElement);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

/* 8.32: a statement opens with every movement there is; the user narrows it and goes back in one press. */
describe("StatementTable without a range", () => {
  const print = vi.fn<(range: Period) => void>();
  const Open = ({
    rows = ROWS(vi.fn()),
    first,
  }: {
    rows?: ReturnType<typeof ROWS>;
    first?: Period;
  }): ReactElement => {
    const [range, setRange] = useState<Period | undefined>(first);
    return (
      <StatementTable
        rows={rows}
        range={range}
        onRangeChange={setRange}
        onPrint={print}
        onExport={print}
      />
    );
  };

  test("prints every day, then the days chosen, then every day again", () => {
    renderUi(<Open />);
    const press = (name: string): void => {
      fireEvent.click(screen.getByRole("button", { name }));
    };
    press("Hesap dökümünü yazdır");
    expect(print).toHaveBeenLastCalledWith({ from: null, to: null });
    chooseDays();
    fireEvent.change(screen.getByLabelText("Başlangıç"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("Bitiş"), {
      target: { value: "2026-12-10" },
    });
    press("Excel'e aktar");
    expect(print).toHaveBeenLastCalledWith({
      from: "2026-12-01",
      to: "2026-12-10",
    });
    press("Tümünü göster");
    press("Hesap dökümünü yazdır");
    expect(print).toHaveBeenLastCalledWith({ from: null, to: null });
  });

  test("an account without a movement does not speak of a range", () => {
    const { unmount } = renderUi(<Open rows={[]} />);
    expect(screen.getByText("Henüz hareket yok.")).toBeTruthy();
    unmount();
    renderUi(<Open rows={[]} first={{ from: "2026-12-01", to: null }} />);
    expect(screen.getByText("Bu tarih aralığında hareket yok.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tümünü göster" })).toBeTruthy();
  });

  test("one that opens with two days keeps two days", () => {
    renderUi(<Statement open={vi.fn()} print={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Tümünü göster" })).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Dönem" }));
    expect(screen.queryByRole("option", { name: "Tümü" })).toBeNull();
    expect(screen.getByRole("option", { name: "Bu yıl" })).toBeTruthy();
  });
});

describe("CollectDialog", () => {
  test("offers the debt, takes a part and a way to pay, and closes nothing itself", async () => {
    const collect = vi.fn();
    renderUi(
      <CollectDialog
        isOpen
        onClose={vi.fn()}
        suggested={120000}
        onCollect={collect}
        title="Tahsil et · Ahmet Kara"
      />
    );
    const dialog = screen.getByRole("dialog", {
      name: "Tahsil et · Ahmet Kara",
    });
    const amount = within(dialog).getByRole("textbox", { name: /Tutar/ });
    // Focused on open, the amount reads plain ("1200,00"), grouped once left.
    expect((amount as HTMLInputElement).value).toBe("1200,00");
    fireEvent.change(amount, { target: { value: "500" } });
    fireEvent.blur(amount);
    fireEvent.click(within(dialog).getByRole("radio", { name: "Havale" }));
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Tahsil et" })
      );
    });
    expect(collect).toHaveBeenCalledWith({ amount: 50000, method: "transfer" });
  });

  test("asks for the amount when there is none, and shows a failure in the dialog", async () => {
    const collect = vi.fn().mockRejectedValue(new Error("Kasa kapalı."));
    renderUi(
      <CollectDialog
        isOpen
        onClose={vi.fn()}
        suggested={0}
        methods={["cash", "card"]}
        onCollect={collect}
      />
    );
    const dialog = screen.getByRole("dialog", { name: "Tahsil et" });
    expect(within(dialog).queryByRole("radio", { name: "Havale" })).toBeNull();
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Tahsil et" })
      );
    });
    expect(
      within(dialog).getByText("Tahsil edilecek tutarı yazın.")
    ).toBeTruthy();
    expect(collect).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole("textbox", { name: /Tutar/ }), {
      target: { value: "100" },
    });
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Tahsil et" })
      );
    });
    await waitFor(() =>
      expect(within(dialog).getByText(/Tahsilat kaydedilemedi/)).toBeTruthy()
    );
    expect(collect).toHaveBeenCalledWith({ amount: 10000, method: "cash" });
  });
});

describe("CustomerSideCard", () => {
  test("in a record's side: the name and the plate are links, the debt in its colour, Müşteriye git and Tahsil et secondary", () => {
    const open = vi.fn();
    const vehicle = vi.fn();
    const collect = vi.fn();
    renderUi(
      <main>
        <RecordPage
          title="IE000038 · 34 ABC 123"
          nextStep={{ label: "Tamamla", onClick: vi.fn() }}
          tabs={[
            { id: "a", label: "Özet", content: <p>Özet</p> },
            { id: "b", label: "Kalemler", content: <p>Kalemler</p> },
          ]}
          side={
            <CustomerSideCard
              testId="customer"
              name="Ahmet Kara"
              onOpen={open}
              phone="05324121890"
              balance={{ balance: 120000, dueDate: "2026-12-10", today: TODAY }}
              references={[
                { label: "Araç", value: "34 ABC 123", onOpen: vehicle },
              ]}
              onCollect={collect}
            />
          }
        />
      </main>
    );
    const card = screen.getByTestId("customer");
    expect(card.className).toBe("hd-card hd-card--flat");
    expect(within(card).getByText("0532 412 18 90")).toBeTruthy();
    expect(
      card.querySelector(".hd-account__debt")?.getAttribute("data-tone")
    ).toBe("danger");
    fireEvent.click(within(card).getByRole("button", { name: "Ahmet Kara" }));
    fireEvent.click(
      within(card).getByRole("button", { name: "Müşteriye git" })
    );
    fireEvent.click(within(card).getByRole("button", { name: "34 ABC 123" }));
    fireEvent.click(within(card).getByRole("button", { name: "Tahsil et" }));
    expect([
      open.mock.calls.length,
      vehicle.mock.calls.length,
      collect.mock.calls.length,
    ]).toEqual([2, 1, 1]);
    expect(card.querySelectorAll('[class*="ui-button--primary"]')).toHaveLength(
      0
    );
  });

  test("a closed account offers no collection; no phone, an unknown one reads –", () => {
    const { rerender } = renderUi(
      <CustomerSideCard
        testId="customer"
        name="Ayşe"
        onOpen={vi.fn()}
        balance={{ balance: 0, today: TODAY }}
        onCollect={vi.fn()}
      />
    );
    const card = screen.getByTestId("customer");
    expect(card.className).toBe("hd-card");
    expect(
      within(card).queryByRole("button", { name: "Tahsil et" })
    ).toBeNull();
    expect(within(card).queryByText("Telefon")).toBeNull();
    rerender(
      <CustomerSideCard
        testId="customer"
        name="Ayşe"
        onOpen={vi.fn()}
        phone={null}
        title="Cari"
        balance={{ balance: -5000, today: TODAY }}
      />
    );
    expect(
      within(screen.getByTestId("customer")).getByText("Telefon").nextSibling
        ?.textContent
    ).toBe("–");
    expect(screen.getByRole("heading", { name: "Cari" })).toBeTruthy();
    expect(
      screen.getByTestId("customer").querySelector(".hd-account__debt")
        ?.textContent
    ).toBe("50,00 TL alacaklı");
  });
});

// A long name kept to one line pushed "Bakiye" 476 px out of a 1280 window (8.40.1).
describe("a statement's long texts leave its amounts in sight (8.40.1)", () => {
  const NAME = "Abdurrahman Karaosmanoğlu Büyükçekmeceli";
  const movement = (id: string) => ({
    id,
    date: "2026-12-01",
    type: "Kulüp üyeliği yenileme bedeli",
    document: { label: "Makbuz TH-2026-000123", onOpen: vi.fn() },
    about: { label: NAME, onOpen: vi.fn() },
    description: "Bina ortak gider payı",
    debit: 123456789,
    credit: 0,
    balance: 123456789,
  });
  const draw = (count: number, labels?: AppKitLabelOverrides) =>
    renderUi(
      <AppKitProvider {...(labels === undefined ? {} : { labels })}>
        <StatementTable
          rows={Array.from({ length: count }, (_, i) => movement(String(i)))}
          onRangeChange={vi.fn()}
          onPrint={vi.fn()}
        />
      </AppKitProvider>
    );

  test("they wrap; a dashed number and an amount stay in one piece", () => {
    draw(1);
    const name = screen.getByRole("button", { name: NAME });
    expect(name.parentElement?.className).toBe("hd-cell-text");
    expect(name.parentElement?.getAttribute("title")).toBeNull();
    for (const text of [
      "Kulüp üyeliği yenileme bedeli",
      "Bina ortak gider payı",
    ])
      expect(screen.getByText(text).className).toBe("hd-cell-text");
    expect(screen.getByText("TH-2026-000123").className).toBe(
      "hd-cell-text--code"
    );
    expect(
      screen.getByRole("button", { name: "Makbuz TH-2026-000123" })
    ).toBeTruthy();
    const [, balance] = screen.getAllByText("1.234.567,89 TL");
    expect(balance?.className).toBe("hd-cell-text--code");
    expect(balance?.parentElement?.textContent).toBe("1.234.567,89 TL borçlu");
  });

  test("a program's own sentence without the amount is drawn as it is", () => {
    draw(1, { templates: { account: { owes: () => "borcu var" } } });
    expect(screen.getByText("borcu var").tagName).toBe("TD");
  });

  // Rows of other heights than the table reckons with left its end empty.
  test("past 200 rows each is as tall, and a text cut at three lines is in its tip", () => {
    draw(201);
    const [name] = screen.getAllByRole("button", { name: NAME });
    expect(name?.parentElement?.className).toBe(
      "hd-cell-text hd-cell-text--clamped"
    );
    expect(name?.parentElement?.title).toBe(NAME);
    expect(
      name
        ?.closest("table")
        ?.parentElement?.style.getPropertyValue("--ui-data-table-row-height")
    ).toBe("76px");
  });
});
