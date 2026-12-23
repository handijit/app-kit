import { act, fireEvent, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { Kurus, Price4, Qty4 } from "@handijitcom/decimal";
import type { ReadOnlyNotice } from "../../lib/index";
import {
  AppKitProvider,
  CollectDialog,
  CompanyLogoField,
  CustomerSideCard,
  DocumentEditor,
  HomePage,
  ListDetail,
  ListPage,
  NavigationProvider,
  ReadOnlyProvider,
  RecordPage,
  ReturnEntry,
  SalesRegister,
  SettingsPage,
  Wizard,
  WriteButton,
  WriteFormDialog,
} from "../../lib/react";
import { RecordFormDialog, recordTerms } from "../../lib/records";
import { createProducts, PRODUCT, term } from "../records/support/products";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

/*
 * ORTAK §11: an ended license leaves the program readable. Every place of the kit that draws a
 * write greys it and says why; reading, printing, exports and backups stay open.
 */

const NOTICE: ReadOnlyNotice = {
  message: "Lisansın süresi doldu; kayıtlarınız yerinde.",
  tooltip: "Program şu an yalnız okunur",
};

const run = vi.fn();
beforeEach(() => {
  run.mockReset();
});

const show = (ui: ReactElement, notice: ReadOnlyNotice | null = NOTICE) =>
  renderUi(
    <AppKitProvider>
      <NavigationProvider initial={{ view: "home" }}>
        <ReadOnlyProvider notice={notice}>
          <main>{ui}</main>
        </ReadOnlyProvider>
      </NavigationProvider>
    </AppKitProvider>
  );

const button = (name: string | RegExp): HTMLElement =>
  screen.getByRole("button", { name });
const isOff = (element: HTMLElement): boolean =>
  (element as HTMLButtonElement).disabled ||
  element.getAttribute("aria-disabled") === "true";

/** The sentence a greyed button gives to a pointer and to the keyboard. */
const reasonOf = (element: HTMLElement): string | undefined => {
  const holder = element.closest<HTMLElement>('[tabindex="0"]') ?? element;
  vi.useFakeTimers();
  fireEvent.focus(holder);
  fireEvent.mouseEnter(holder);
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  vi.useRealTimers();
  const described = element.getAttribute("aria-describedby");
  return (
    screen.queryByRole("tooltip")?.textContent ??
    (described === null
      ? undefined
      : (document.getElementById(described)?.textContent ?? undefined))
  );
};

const action = (label: string, isWrite?: boolean) => ({
  label,
  onClick: run,
  ...(isWrite === undefined ? {} : { isWrite }),
});

const list = (
  primary: ReturnType<typeof action>,
  empty = action("İlk müşteriyi ekle")
): ReactElement => (
  <ListPage
    title="Müşteriler"
    search={{ value: "", onChange: vi.fn(), placeholder: "Müşteri ara" }}
    primaryAction={primary}
    isEmpty
    empty={{ title: "Müşteri yok", action: empty }}
  >
    {null}
  </ListPage>
);

const home = (
  primary: ReturnType<typeof action>,
  row = action("Aç")
): ReactElement => (
  <HomePage
    primaryAction={primary}
    tiles={[]}
    nextUp={[{ id: "1", title: "34 ABC 123", onOpen: vi.fn(), action: row }]}
  />
);

const record = (hasPrint = false): ReactElement => (
  <RecordPage
    title="34 ABC 123"
    nextStep={{ label: "Teslim et", onClick: run, isWrite: true }}
    secondaryActions={[
      { id: "offer", label: "Teklifi aç", onSelect: run },
      { id: "line", label: "Kalem ekle", onSelect: run, isWrite: true },
    ]}
    actions={[
      ...(hasPrint ? [{ id: "print", label: "Yazdır", onSelect: run }] : []),
      { id: "delete", label: "Sil", onSelect: run, isDanger: true },
      {
        id: "hide",
        label: "Listeden kaldır",
        onSelect: run,
        isDanger: true,
        isWrite: false,
      },
    ]}
    tabs={[{ id: "a", label: "Bilgiler", content: <p>Renault</p> }]}
  />
);

const settings = (isWrite?: boolean): ReactElement => (
  <SettingsPage
    current="company"
    onSelect={vi.fn()}
    sections={[
      {
        id: "company",
        label: "Firma",
        content: <input aria-label="Ad" />,
        isDirty: true,
        onSave: run,
        ...(isWrite === undefined ? {} : { isWrite }),
      },
    ]}
  />
);

const wizard = (isWrite?: boolean): ReactElement => (
  <Wizard
    title="Yeni araç"
    steps={[
      { id: "a", label: "Araç", render: () => <input aria-label="Plaka" /> },
      { id: "b", label: "Özet", render: () => <input aria-label="Not" /> },
    ]}
    onFinish={run}
    {...(isWrite === undefined ? {} : { isWrite })}
  />
);

const register = (): ReactElement => (
  <SalesRegister
    lines={[
      {
        id: "1",
        name: "Su",
        quantity: 10_000 as Qty4,
        unitDecimals: 0,
        unitPrice: 50_000 as Price4,
        total: 500 as Kurus,
      },
    ]}
    totals={[]}
    onScan={() => true}
    onQuantityChange={vi.fn()}
    onRemove={vi.fn()}
    payments={[{ id: "cash", label: "Nakit", shortcut: "F8", onPay: run }]}
    testId="register"
  />
);

const LOCKED: [string, () => ReactElement, string | RegExp][] = [
  ["a list's Yeni", () => list(action("Yeni müşteri")), "Yeni müşteri"],
  [
    "an empty list's action",
    () => list(action("Yeni müşteri")),
    "İlk müşteriyi ekle",
  ],
  [
    "the home page's action",
    () => home(action("Yeni iş emri")),
    "Yeni iş emri",
  ],
  [
    "a waiting row's write",
    () => home(action("Yeni iş emri"), action("Teslim et", true)),
    "Teslim et",
  ],
  ["a record's writing next step", () => record(), "Teslim et"],
  ["a record's visible write", () => record(), "Kalem ekle"],
  ["a settings section's save", settings, "Kaydet"],
  [
    "a list with detail's Yeni",
    () => (
      <ListDetail<{ id: string }>
        title="Öğrenciler"
        columns={[
          { key: "id", label: "No", width: "1fr", render: (row) => row.id },
        ]}
        rows={[]}
        rowKey={(row) => row.id}
        selectedKey={null}
        onSelect={vi.fn()}
        renderDetail={() => null}
        onCreate={run}
        empty={{ title: "Öğrenci yok" }}
      />
    ),
    /^Yeni/,
  ],
  [
    "Tahsil et beside a record",
    () => (
      <CustomerSideCard
        name="Ahmet Kara"
        onOpen={vi.fn()}
        balance={{ balance: 100, today: "2026-12-22" }}
        onCollect={run}
      />
    ),
    "Tahsil et",
  ],
  [
    "the collection's save",
    () => (
      <CollectDialog isOpen onClose={vi.fn()} suggested={100} onCollect={run} />
    ),
    /Tahsil et|Kaydet/,
  ],
  [
    "a form dialog's save",
    () => (
      <WriteFormDialog
        isOpen
        onClose={vi.fn()}
        title="Ödeme"
        submitLabel="Kaydet"
        onSubmit={run}
      >
        <input aria-label="Tutar" />
      </WriteFormDialog>
    ),
    "Kaydet",
  ],
  [
    "a record form dialog's save",
    () => (
      <RecordFormDialog
        isOpen
        onClose={vi.fn()}
        definition={PRODUCT}
        terms={recordTerms(PRODUCT, term)}
        client={createProducts().client}
        row={null}
        fields={["name"]}
        title="Ürün ekle"
        submitLabel="Ekle"
        onSaved={run}
      />
    ),
    "Ekle",
  ],
  [
    "the logo's upload",
    () => <CompanyLogoField value={null} onChange={run} />,
    /yükle|seç/i,
  ],
  [
    "a queue's save",
    () => (
      <ReturnEntry
        label="Saha dönüşü"
        items={[{ id: "v1", title: "Ayşe Yılmaz", status: "pending" }]}
        currentId="v1"
        onSelect={vi.fn()}
        renderForm={() => <input aria-label="Sayaç" />}
        onSubmit={run}
      />
    ),
    /^Kaydet/,
  ],
  [
    "a document's new line",
    () => (
      <DocumentEditor<{ id: string }>
        title="Fatura"
        columns={[
          {
            key: "id",
            label: "Kalem",
            width: "1fr",
            render: (line) => line.id,
          },
        ]}
        lines={[{ id: "1" }]}
        lineKey={(line) => line.id}
        onLinesChange={vi.fn()}
        onAddLine={run}
        totals={[]}
        actions={[]}
      />
    ),
    "Satır ekle",
  ],
  ["a sale's payment", register, /Nakit/],
];

describe("a write while the program is read-only", () => {
  test("a sale is only looked at: nothing scans, counts, removes or empties", () => {
    show(
      <SalesRegister
        lines={[
          {
            id: "1",
            name: "Su",
            quantity: 20_000 as Qty4,
            unitDecimals: 0,
            unitPrice: 50_000 as Price4,
            total: 1_000 as Kurus,
          },
        ]}
        totals={[]}
        onScan={() => true}
        onQuantityChange={run}
        onRemove={run}
        onClear={run}
        payments={[]}
        testId="register"
      />
    );
    const scan = screen.getByRole("textbox") as HTMLInputElement;
    expect(scan.disabled).toBe(true);
    for (const name of [
      "Bir azalt: Su",
      "Bir artır: Su",
      "Satırı sil: Su",
      "Satışı temizle",
    ])
      expect(isOff(button(name))).toBe(true);
    fireEvent.keyDown(screen.getByTestId("register"), {
      key: "Backspace",
      ctrlKey: true,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  test.each(LOCKED)("%s is greyed and says why", async (_, ui, name) => {
    show(ui());
    const target = button(name);
    expect(isOff(target)).toBe(true);
    fireEvent.click(target);
    expect(run).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
    expect(reasonOf(target)).toBe(NOTICE.tooltip);
  });

  test.each(LOCKED)("%s is open otherwise", (_, ui, name) => {
    show(ui(), null);
    expect(isOff(button(name))).toBe(false);
  });
});

describe("what stays open while the program is read-only", () => {
  test.each([
    ["a list's print", () => list(action("Listeyi yazdır")), "Listeyi yazdır"],
    [
      "an action that says so",
      () => list(action("Dışa aktar", false)),
      "Dışa aktar",
    ],
    [
      "the home page's print",
      () => home(action("Formları yazdır")),
      "Formları yazdır",
    ],
    ["a waiting row's Aç", () => home(action("Yeni iş")), "Aç"],
    ["a record's reading action", () => record(), "Teklifi aç"],
    ["a record's print", () => record(true), "Yazdır"],
    ["a section outside the file", () => settings(false), "Kaydet"],
  ])("%s", (_, ui, name) => {
    show(ui());
    fireEvent.click(button(name));
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("a record's delete is locked in the menu, an action that only looks destructive is not", () => {
    show(record());
    fireEvent.click(button("Diğer işlemler"));
    const item = (name: string) => screen.getByRole("menuitem", { name });
    expect(isOff(item("Sil"))).toBe(true);
    expect(isOff(item("Listeden kaldır"))).toBe(false);
  });

  test("a list's menu locks its writes and leaves the rest open", () => {
    show(
      <ListPage
        title="Kasa ve banka"
        search={{ value: "", onChange: vi.fn(), placeholder: "Ara" }}
        moreActions={[
          { id: "move", label: "Virman", onSelect: run, isWrite: true },
          { id: "old", label: "Geçmiş gün sonları", onSelect: run },
        ]}
        empty={{ title: "Kasa yok" }}
      >
        {null}
      </ListPage>
    );
    fireEvent.click(button(/işlemler/));
    const item = (name: string) => screen.getByRole("menuitem", { name });
    expect(isOff(item("Virman"))).toBe(true);
    expect(isOff(item("Geçmiş gün sonları"))).toBe(false);
  });

  test("a wizard's steps can be read; only its finish is locked, by the keys too", async () => {
    show(wizard());
    const next = async (): Promise<void> => {
      await act(async () => {
        fireEvent.click(button("İleri"));
        await Promise.resolve();
      });
    };
    await next();
    const finish = button("Bitir");
    expect(isOff(finish)).toBe(true);
    const field = screen.getByLabelText("Not");
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(run).not.toHaveBeenCalled();
  });

  test("a wizard that writes nothing finishes", async () => {
    show(wizard(false));
    for (const name of ["İleri", "Bitir"])
      await act(async () => {
        fireEvent.click(button(name));
        await Promise.resolve();
      });
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("a wizard's step that writes is locked under its own name (8.16)", () => {
    const steps = [
      {
        id: "a",
        label: "Araç",
        nextLabel: "Kabul et",
        isWrite: true,
        validate: run,
        render: () => <input aria-label="Plaka" />,
      },
      { id: "b", label: "Özet", render: () => null },
    ];
    const view = show(<Wizard title="Kabul" steps={steps} onFinish={run} />);
    expect(isOff(button("Kabul et"))).toBe(true);
    fireEvent.keyDown(screen.getByLabelText("Plaka"), { key: "Enter" });
    expect(run).not.toHaveBeenCalled();
    view.unmount();
    show(<Wizard title="Kabul" steps={steps} onFinish={run} />, null);
    expect(isOff(button("Kabul et"))).toBe(false);
  });

  test("the keys save nothing: a section's Enter, a sale's payment key", () => {
    const view = show(settings());
    fireEvent.keyDown(screen.getByLabelText("Ad"), { key: "Enter" });
    expect(run).not.toHaveBeenCalled();
    view.unmount();
    show(register());
    fireEvent.keyDown(screen.getByTestId("register"), { key: "F8" });
    expect(run).not.toHaveBeenCalled();
  });

  test("the mode's reason stands over the button's own", () => {
    show(
      <WriteButton disabled disabledReason="Önce bir satır seçin">
        Sil
      </WriteButton>
    );
    expect(reasonOf(button("Sil"))).toBe(NOTICE.tooltip);
  });
});
