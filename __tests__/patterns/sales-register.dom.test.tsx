import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { Kurus, Price4, Qty4 } from "@handijitcom/decimal";
import { afterEach, describe, expect, test, vi } from "vitest";

import type { ReactElement, ReactNode } from "react";

import {
  SALES_KEYS,
  SalesRegister,
  useProgramShortcuts,
} from "../../lib/react";
import type {
  SaleLine,
  SalePayment,
  SalesRegisterProps,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

const LINES: SaleLine[] = [
  {
    id: "l1",
    name: "Ekmek",
    detail: "8690000000011",
    quantity: 20_000 as Qty4,
    unitDecimals: 0,
    unitPrice: 150_000 as Price4,
    total: 3_000 as Kurus,
  },
  {
    id: "l2",
    name: "Peynir",
    quantity: 5_000 as Qty4,
    unitDecimals: 3,
    unit: "kg",
    unitPrice: 4_000_000 as Price4,
    total: 20_000 as Kurus,
  },
  {
    id: "l3",
    name: "Su",
    quantity: 10_000 as Qty4,
    unitDecimals: 0,
    unitPrice: 50_000 as Price4,
    total: 500 as Kurus,
  },
];

const TOTALS = [
  { label: "Ara toplam", amount: 19_600 as Kurus },
  { label: "KDV", amount: 3_900 as Kurus },
  { label: "Genel toplam", amount: 23_500 as Kurus, isGrand: true },
];

type Setup = Partial<SalesRegisterProps>;

const payments = (cash = vi.fn(), card = vi.fn()): SalePayment[] => [
  { id: "cash", label: "Nakit", shortcut: "F8", onPay: cash },
  { id: "card", label: "Kart", shortcut: "F9", onPay: card, isDisabled: true },
  { id: "credit", label: "Veresiye", onPay: vi.fn() },
];

const renderRegister = (props: Setup = {}): ReturnType<typeof renderPattern> =>
  renderPattern(
    <SalesRegister
      lines={LINES}
      totals={TOTALS}
      onScan={() => true}
      onQuantityChange={vi.fn()}
      onRemove={vi.fn()}
      payments={payments()}
      testId="register"
      {...props}
    />
  );

const scan = (): HTMLInputElement =>
  screen.getByRole("textbox", {
    name: "Barkod okutun ya da ürün arayın",
  }) as HTMLInputElement;
const press = (
  key: string,
  init: Partial<KeyboardEventInit> = {},
  target: Element = scan()
): boolean => fireEvent.keyDown(target, { key, ...init });
/** Moves the clock the double presses are told apart by. */
const pass = (ms: number): void => {
  const now = performance.now();
  vi.spyOn(performance, "now").mockReturnValue(now + ms);
};
const currentLine = (): string | null =>
  document.querySelector("tr[aria-current]")?.querySelector("strong")
    ?.textContent ?? null;
const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

const tick = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });
  });
};

describe("SalesRegister", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("should draw the sale's lines, totals and payments with the scan bar focused", async () => {
    renderRegister({
      customer: <p>Perakende</p>,
      actions: <button type="button">Beklet</button>,
    });
    expect(document.activeElement).toBe(scan());
    expect(scan().hasAttribute("data-scan-field")).toBe(true);
    const table = screen.getByRole("table", { name: "Satış satırları" });
    const rows = within(table).getAllByRole("row");
    expect(rows.map((row) => row.textContent)).toEqual([
      "ÜrünMiktarFiyatTutarSatırı sil",
      "Ekmek8690000000011215,0030,00 TL",
      "Peynir0,5 kg400,00200,00 TL",
      "Su15,005,00 TL",
    ]);
    // Without a choice the last line is the current one.
    expect(currentLine()).toBe("Su");
    expect(
      (
        screen.getByRole("button", {
          name: "Bir azalt: Su",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Bir azalt: Ekmek",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
    expect(
      [...document.querySelectorAll(".hd-sales__total")].map((total) => [
        total.textContent,
        total.getAttribute("data-grand"),
      ])
    ).toEqual([
      ["Ara toplam196,00 TL", null],
      ["KDV39,00 TL", null],
      ["Genel toplam235,00 TL", "true"],
    ]);
    const group = screen.getByRole("group", { name: "Ödeme" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => [
          button.textContent,
          (button as HTMLButtonElement).disabled,
        ])
    ).toEqual([
      ["NakitF8", false],
      ["KartF9", true],
      ["Veresiye", false],
    ]);
    expect(screen.getByText("Perakende").textContent).toBe("Perakende");
    expect(screen.queryByRole("button", { name: "Satışı temizle" })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should document its keys", () => {
    expect(SALES_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["sales.scan", "F2"],
      ["sales.select", "ArrowDown"],
      ["sales.open", "Enter"],
      ["sales.increase", "+"],
      ["sales.decrease", "-"],
      ["sales.remove", "Delete"],
      ["sales.clear", "Mod+Backspace"],
    ]);
  });

  test("should choose a line with the arrows from the scan bar", () => {
    renderRegister();
    press("ArrowUp");
    expect(currentLine()).toBe("Peynir");
    press("ArrowUp");
    press("ArrowUp");
    expect(currentLine()).toBe("Ekmek");
    press("ArrowDown");
    expect(currentLine()).toBe("Peynir");
    press("ArrowDown");
    press("ArrowDown");
    expect(currentLine()).toBe("Su");
    fireEvent.click(screen.getByText("Ekmek"));
    expect(currentLine()).toBe("Ekmek");
  });

  test("should change, remove and keep the chosen line from the empty scan bar", () => {
    const onQuantityChange = vi.fn();
    const onRemove = vi.fn();
    renderRegister({ onQuantityChange, onRemove });
    press("ArrowUp");
    press("ArrowUp");
    expect(press("+")).toBe(false);
    expect(onQuantityChange).toHaveBeenLastCalledWith("l1", 30_000);
    expect(press("-")).toBe(false);
    expect(onQuantityChange).toHaveBeenLastCalledWith("l1", 10_000);
    expect(press("Delete")).toBe(false);
    expect(onRemove).toHaveBeenLastCalledWith("l1");
    // One unit cannot go lower: "-" is typed.
    press("ArrowDown");
    press("ArrowDown");
    expect(press("-")).toBe(true);
    expect(onQuantityChange).toHaveBeenCalledTimes(2);
    expect(press("a")).toBe(true);
  });

  test("should type +, - and Delete into a scan bar that holds text", () => {
    const onQuantityChange = vi.fn();
    const onRemove = vi.fn();
    renderRegister({ onQuantityChange, onRemove });
    fireEvent.change(scan(), { target: { value: "869" } });
    expect(press("+")).toBe(true);
    expect(press("-")).toBe(true);
    expect(press("Delete")).toBe(true);
    expect(onQuantityChange).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
    press("Escape");
    expect(scan().value).toBe("");
  });

  test("should change and remove lines with their buttons", () => {
    const onQuantityChange = vi.fn();
    const onRemove = vi.fn();
    renderRegister({ onQuantityChange, onRemove });
    fireEvent.click(screen.getByRole("button", { name: "Bir artır: Peynir" }));
    expect(onQuantityChange).toHaveBeenLastCalledWith("l2", 15_000);
    fireEvent.click(screen.getByRole("button", { name: "Bir azalt: Ekmek" }));
    expect(onQuantityChange).toHaveBeenLastCalledWith("l1", 10_000);
    screen.getByRole("button", { name: "Satırı sil: Su" }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Satırı sil: Su" }));
    expect(onRemove).toHaveBeenCalledWith("l3");
    expect(document.activeElement).toBe(scan());
  });

  test("should scan with Enter and choose the new line", async () => {
    const onScan = vi.fn(() => Promise.resolve(true));
    renderRegister({ onScan });
    press("ArrowUp");
    fireEvent.change(scan(), { target: { value: " 8690000000011 " } });
    expect(press("Enter")).toBe(false);
    expect(scan().value).toBe("");
    await settle();
    expect(onScan).toHaveBeenCalledWith("8690000000011");
    expect(currentLine()).toBe("Su");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("should say at once that a barcode found nothing and clear it with Escape", async () => {
    renderRegister({ onScan: () => false });
    fireEvent.change(scan(), { target: { value: "123" } });
    press("Enter");
    await settle();
    expect(screen.getByRole("alert").textContent).toBe('"123" bulunamadı');
    expect(await violationsInBothThemes()).toEqual([]);
    press("Escape");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("should say why a scan failed", async () => {
    renderRegister({
      onScan: () => Promise.reject(new Error("Fiyat listesi okunamadı")),
    });
    fireEvent.change(scan(), { target: { value: "123" } });
    press("Enter");
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      "Fiyat listesi okunamadı"
    );
  });

  test("should not scan an empty bar", () => {
    const onScan = vi.fn(() => true);
    renderRegister({ onScan });
    expect(press("Enter")).toBe(true);
    expect(onScan).not.toHaveBeenCalled();
  });

  test("should open a line by its name and the chosen one with Enter", async () => {
    const onLineOpen = vi.fn();
    const onScan = vi.fn(() => true);
    renderRegister({ onLineOpen, onScan });
    fireEvent.click(screen.getByRole("button", { name: "Ekmek" }));
    expect(onLineOpen).toHaveBeenLastCalledWith("l1");
    expect(currentLine()).toBe("Ekmek");
    press("ArrowDown");
    expect(press("Enter")).toBe(false);
    expect(onLineOpen).toHaveBeenLastCalledWith("l2");
    // A barcode in the bar is scanned, not taken for the line.
    fireEvent.change(scan(), { target: { value: "869" } });
    press("Enter");
    await settle();
    expect(onScan).toHaveBeenCalledWith("869");
    expect(onLineOpen).toHaveBeenCalledTimes(2);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should leave a fixed quantity alone, by button and by key", () => {
    const onQuantityChange = vi.fn();
    const onRemove = vi.fn();
    renderRegister({
      lines: LINES.map((line) => ({ ...line, isQuantityFixed: true })),
      onQuantityChange,
      onRemove,
    });
    expect(screen.queryByRole("button", { name: /^Bir (artır|azalt)/ })).toBe(
      null
    );
    press("ArrowUp");
    press("ArrowUp");
    expect(press("+")).toBe(true);
    expect(press("-")).toBe(true);
    expect(onQuantityChange).not.toHaveBeenCalled();
    press("Delete");
    expect(onRemove).toHaveBeenCalledWith("l1");
  });

  test("should go back to the scan bar with F2", () => {
    renderRegister({ actions: <button type="button">Beklet</button> });
    const hold = screen.getByRole("button", { name: "Beklet" });
    hold.focus();
    press("F2", {}, hold);
    expect(document.activeElement).toBe(scan());
  });

  test("should pay on a payment's function key and button", () => {
    const cash = vi.fn();
    const card = vi.fn();
    renderRegister({ payments: payments(cash, card) });
    press("F8");
    expect(cash).toHaveBeenCalledTimes(1);
    // A way to pay that is off keeps its key from the program, and does nothing.
    expect(press("F9")).toBe(false);
    expect(card).not.toHaveBeenCalled();
    pass(500);
    fireEvent.click(screen.getByRole("button", { name: "NakitF8" }));
    expect(cash).toHaveBeenCalledTimes(2);
  });

  test("should pay and find the scan bar wherever the focus is", () => {
    const cash = vi.fn();
    renderRegister({ payments: payments(cash) });
    scan().blur();
    expect(press("F8", {}, document.body)).toBe(false);
    expect(cash).toHaveBeenCalledTimes(1);
    press("F2", {}, document.body);
    expect(document.activeElement).toBe(scan());
  });

  test("should take one payment for a key held down, pressed twice or still at work", async () => {
    let finish = (): void => undefined;
    const cash = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    renderRegister({ payments: payments(cash) });
    press("F8");
    press("F8", { repeat: true });
    pass(5000);
    press("F8");
    expect(cash).toHaveBeenCalledTimes(1);
    finish();
    await settle();
    press("F8");
    expect(cash).toHaveBeenCalledTimes(1);
    pass(500);
    press("F8");
    expect(cash).toHaveBeenCalledTimes(2);
  });

  test("should let go after a payment that threw", () => {
    const cash = vi.fn(() => {
      throw new Error("Kasa kapalı");
    });
    const onError = vi.fn((event: ErrorEvent) => {
      event.preventDefault();
    });
    window.addEventListener("error", onError);
    renderRegister({ payments: payments(cash) });
    press("F8");
    pass(500);
    press("F8");
    window.removeEventListener("error", onError);
    expect(cash).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  test("should open no line while Enter is held", () => {
    const onLineOpen = vi.fn();
    renderRegister({ onLineOpen });
    press("Enter", { repeat: true });
    expect(onLineOpen).not.toHaveBeenCalled();
  });

  test("should take no key and no focus while a dialog is open, then get the focus back", async () => {
    const cash = vi.fn();
    const Page = ({ isOpen }: { isOpen: boolean }): ReactElement => (
      <>
        <button type="button">Menü</button>
        <SalesRegister
          lines={LINES}
          totals={TOTALS}
          onScan={() => true}
          onQuantityChange={vi.fn()}
          onRemove={vi.fn()}
          payments={payments(cash)}
        />
        {isOpen && (
          <div role="dialog" aria-modal="true" aria-label="Ödeme">
            <button type="button">İçeride</button>
          </div>
        )}
      </>
    );
    const { rerender } = renderPattern(<Page isOpen={false} />);
    const opener = screen.getByRole("button", { name: "Menü" });
    fireEvent.pointerDown(opener);
    opener.focus();
    rerender(<Page isOpen />);
    const inside = screen.getByRole("button", { name: "İçeride" });
    inside.focus();
    await tick();
    fireEvent.pointerDown(inside);
    press("F8", {}, inside);
    expect(cash).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(inside);
    rerender(<Page isOpen={false} />);
    // The dialog gives the focus to its opener, late.
    await tick();
    opener.focus();
    await waitFor(() => expect(document.activeElement).toBe(scan()));
    // The user's own move is theirs.
    fireEvent.keyDown(scan(), { key: "Tab" });
    opener.focus();
    await tick();
    expect(document.activeElement).toBe(opener);
  });

  test("should get the focus back from a dialog that stays on the page and only opens", async () => {
    renderRegister({ actions: <button type="button">Beklet</button> });
    const dialog = document.createElement("div");
    dialog.setAttribute("aria-modal", "true");
    document.body.append(dialog);
    await tick();
    const hold = screen.getByRole("button", { name: "Beklet" });
    fireEvent.pointerDown(hold);
    hold.focus();
    await tick();
    expect(document.activeElement).toBe(hold);
    // It opens and closes before the focus ever goes into it.
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("open", "");
    await tick();
    dialog.removeAttribute("role");
    dialog.removeAttribute("open");
    await tick();
    expect(document.activeElement).toBe(scan());
    dialog.remove();
  });

  test("should take the focus once loaded, never from a field somebody types in", async () => {
    const register = (isLoading: boolean): ReactElement => (
      <>
        <input aria-label="Müşteri" />
        <SalesRegister
          lines={LINES}
          totals={TOTALS}
          onScan={() => true}
          onQuantityChange={vi.fn()}
          onRemove={vi.fn()}
          payments={payments()}
          isLoading={isLoading}
        />
      </>
    );
    const { rerender } = renderPattern(register(true));
    rerender(register(false));
    expect(document.activeElement).toBe(scan());
    const other = screen.getByRole("textbox", { name: "Müşteri" });
    fireEvent.pointerDown(other);
    other.focus();
    rerender(register(true));
    rerender(register(false));
    await tick();
    expect(document.activeElement).toBe(other);
  });

  test("should take its key before the program's and say that they clash", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const program = vi.fn();
    const other = vi.fn();
    const cash = vi.fn();
    const Program = ({ children }: { children: ReactNode }): ReactNode => {
      useProgramShortcuts([
        { shortcut: "F8", run: program },
        { shortcut: "F4", run: other },
      ]);
      return children;
    };
    renderPattern(
      <Program>
        <SalesRegister
          lines={LINES}
          totals={TOTALS}
          onScan={() => true}
          onQuantityChange={vi.fn()}
          onRemove={vi.fn()}
          payments={payments(cash)}
        />
      </Program>
    );
    press("F8", {}, document.body);
    press("F4", {}, document.body);
    expect(cash).toHaveBeenCalledTimes(1);
    expect(program).not.toHaveBeenCalled();
    expect(other).toHaveBeenCalledTimes(1);
    expect(said.mock.calls).toEqual([
      [
        "app-kit: F8 is a shortcut of the program and of the open screen; only the screen's runs.",
      ],
    ]);
  });

  test("should empty the sale after the user agrees", async () => {
    // ui's dialog keeps the page where it was; jsdom cannot scroll.
    const scrollTo = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);
    const onClear = vi.fn();
    renderRegister({ onClear });
    press("Backspace", { ctrlKey: true });
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain(
      "Satıştaki bütün satırlar silinsin mi?"
    );
    expect(await violationsInBothThemes()).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Vazgeç" }));
    expect(onClear).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(scan());
    fireEvent.click(screen.getByRole("button", { name: "Satışı temizle" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Satışı temizle",
      })
    );
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(scan());
    scrollTo.mockRestore();
  });

  test("should offer nothing to pay or clear in an empty sale", async () => {
    const cash = vi.fn();
    const onClear = vi.fn();
    renderRegister({ lines: [], payments: payments(cash), onClear });
    expect(screen.queryByRole("table")).toBeNull();
    expect(document.querySelector(".hd-sales__empty")?.textContent).toBe(
      "Satış boşÜrünün barkodunu okutun ya da adını yazıp Enter'a basın."
    );
    press("F8");
    press("Backspace", { ctrlKey: true });
    press("ArrowDown");
    expect(press("+")).toBe(true);
    expect(cash).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      (
        screen.getByRole("button", {
          name: "Satışı temizle",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "NakitF8" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should write amounts in the sale's currency", () => {
    renderRegister({ currency: "EUR", lines: LINES.slice(2) });
    expect(document.querySelector(".hd-sales__lines tbody")?.textContent).toBe(
      "Su15,005,00 EUR"
    );
  });

  test("should draw its loading and failed states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderRegister({ isLoading: true });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(
      <SalesRegister
        lines={LINES}
        totals={TOTALS}
        onScan={() => true}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
        payments={[]}
        error="Kasa açılamadı"
        onRetry={onRetry}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("SalesRegister's order (TASARIM sections 6 and 8)", () => {
  test("should have one primary: the first way to pay", () => {
    renderPattern(
      <SalesRegister
        lines={LINES}
        totals={TOTALS}
        payments={[
          { id: "cash", label: "Nakit", onPay: vi.fn() },
          { id: "card", label: "Kart", onPay: vi.fn() },
          { id: "account", label: "Veresiye", onPay: vi.fn() },
        ]}
        onScan={() => true}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    const kinds = ["Nakit", "Kart", "Veresiye"].map((name) =>
      /primary/u.test(screen.getByRole("button", { name }).className)
    );
    expect(kinds).toEqual([true, false, false]);
  });

  test("should keep the sale and what stands beside it in a card each", () => {
    renderPattern(
      <SalesRegister
        lines={[]}
        totals={TOTALS}
        payments={[{ id: "cash", label: "Nakit", onPay: vi.fn() }]}
        customer={<p>Perakende</p>}
        onScan={() => true}
        onQuantityChange={vi.fn()}
        onRemove={vi.fn()}
      />
    );
    const cards = [...document.querySelectorAll(".hd-card")];
    expect(cards).toHaveLength(2);
    expect(cards[0]?.contains(screen.getByRole("textbox"))).toBe(true);
    expect(cards[0]?.querySelector(".hd-sales__empty")).not.toBeNull();
    expect(cards[1]?.contains(screen.getByText("Perakende"))).toBe(true);
    expect(
      cards[1]?.contains(screen.getByRole("button", { name: "Nakit" }))
    ).toBe(true);
  });
});
