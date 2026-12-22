import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  DOCUMENT_KEYS,
  DocumentEditor,
  ReadOnlyProvider,
} from "../../lib/react";
import type {
  DocumentAction,
  DocumentEditorProps,
  GridColumn,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

type Line = { id: string; product: string; quantity: string };

const LINES: Line[] = [
  { id: "l1", product: "Vida", quantity: "10" },
  { id: "l2", product: "Somun", quantity: "4" },
];

const COLUMNS: GridColumn<Line>[] = [
  {
    key: "product",
    label: "Ürün",
    width: "1fr",
    isRowHeader: true,
    render: (line) => line.product,
  },
  {
    key: "quantity",
    label: "Miktar",
    width: "90px",
    align: "end",
    render: (line) => line.quantity,
    edit: {
      text: (line) => line.quantity,
      parse: (text) => ({ value: text }),
    },
  },
];

const actions = (
  save = vi.fn(),
  approve = vi.fn(),
  print = vi.fn()
): DocumentAction[] => [
  {
    id: "print",
    label: "Yazdır",
    shortcut: "Mod+P",
    run: print,
    isWrite: false,
  },
  { id: "save", label: "Kaydet", shortcut: "Mod+S", run: save },
  {
    id: "approve",
    label: "Onayla",
    shortcut: "Mod+Enter",
    run: approve,
    isPrimary: true,
  },
  { id: "cancel", label: "İptal et", run: vi.fn(), isDisabled: true },
];

type Props = Partial<DocumentEditorProps<Line>>;

const Editor = (props: Props): ReactElement => (
  <DocumentEditor<Line>
    title="Satış faturası SF-2026-0042"
    header={<p>Cari: Ayşe Yılmaz</p>}
    columns={COLUMNS}
    lines={LINES}
    lineKey={(line) => line.id}
    onLinesChange={vi.fn()}
    totals={[
      { label: "Ara toplam", value: "100,00" },
      { label: "Genel toplam", value: "120,00", isGrand: true },
    ]}
    actions={actions()}
    testId="document"
    {...props}
  />
);

const root = (): HTMLElement => screen.getByTestId("document");
const bar = (): HTMLElement =>
  screen.getByRole("group", { name: "Belge eylemleri" });
const button = (name: string): HTMLButtonElement =>
  within(bar()).getByRole("button", { name }) as HTMLButtonElement;
const press = (key: string, init: Partial<KeyboardEventInit> = {}): boolean =>
  fireEvent.keyDown(root(), { key, ...init });

describe("DocumentEditor", () => {
  test("should draw the head, the lines, the totals and the bar", async () => {
    renderPattern(
      <Editor
        status={{ label: "Taslak" }}
        footer={<p>Not: teslimde ödeme</p>}
      />
    );
    expect(
      screen.getByRole("heading", { name: "Satış faturası SF-2026-0042" })
        .tagName
    ).toBe("H2");
    expect(screen.getByText("Taslak").textContent).toBe("Taslak");
    expect(screen.getByText("Cari: Ayşe Yılmaz").textContent).toBe(
      "Cari: Ayşe Yılmaz"
    );
    expect(
      screen
        .getByRole("grid", { name: "Satırlar" })
        .getAttribute("aria-readonly")
    ).toBeNull();
    expect(
      [...document.querySelectorAll(".hd-document__total")].map((total) => [
        total.textContent,
        total.getAttribute("data-grand"),
      ])
    ).toEqual([
      ["Ara toplam100,00", null],
      ["Genel toplam120,00", "true"],
    ]);
    expect(
      within(bar())
        .getAllByRole("button")
        .map((item) => [item.textContent, (item as HTMLButtonElement).disabled])
    ).toEqual([
      ["YazdırCtrl+P", false],
      ["KaydetCtrl+S", false],
      ["OnaylaCtrl+Enter", false],
      ["İptal et", true],
    ]);
    expect(screen.queryByRole("button", { name: "Satır ekle" })).toBeNull();
    expect(screen.getByText("Not: teslimde ödeme").textContent).toBe(
      "Not: teslimde ödeme"
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should document its keys", () => {
    expect(DOCUMENT_KEYS.map((key) => [key.id, key.shortcut])).toEqual([
      ["document.save", "Mod+S"],
      ["document.approve", "Mod+Enter"],
      ["document.removeLine", "Mod+Backspace"],
    ]);
  });

  test("should run its actions on their shortcuts and buttons", () => {
    const save = vi.fn();
    const approve = vi.fn();
    const print = vi.fn();
    const onRemoveLine = vi.fn();
    renderPattern(
      <Editor
        actions={actions(save, approve, print)}
        onRemoveLine={onRemoveLine}
      />
    );
    press("s", { ctrlKey: true });
    expect(save).toHaveBeenCalledTimes(1);
    press("Enter", { ctrlKey: true });
    expect(approve).toHaveBeenCalledTimes(1);
    press("p", { ctrlKey: true });
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.click(button("KaydetCtrl+S"));
    expect(save).toHaveBeenCalledTimes(2);
    fireEvent.click(button("YazdırCtrl+P"));
    expect(print).toHaveBeenCalledTimes(2);
    // ⌘⌫ removes the active line.
    const first = document.querySelector<HTMLElement>(
      '[data-cell="0:1"]'
    ) as HTMLElement;
    act(() => {
      first.focus();
    });
    fireEvent.keyDown(first, { key: "Backspace", ctrlKey: true });
    expect(onRemoveLine).toHaveBeenCalledWith(LINES[0]);
  });

  test("should edit its lines and add one", () => {
    const onAddLine = vi.fn();
    renderPattern(<Editor onAddLine={onAddLine} />);
    fireEvent.click(screen.getByRole("button", { name: "Satır ekle" }));
    expect(onAddLine).toHaveBeenCalledTimes(1);
  });

  test("should offer a first line in an empty document", async () => {
    const onAddLine = vi.fn();
    renderPattern(<Editor lines={[]} onAddLine={onAddLine} />);
    const add = screen.getAllByRole("button", { name: "Satır ekle" });
    expect(add).toHaveLength(1);
    fireEvent.click(add[0] as HTMLElement);
    expect(onAddLine).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should show a final document read only, with why", async () => {
    const save = vi.fn();
    const print = vi.fn();
    const onAddLine = vi.fn();
    renderPattern(
      <Editor
        isFinal
        status={{ label: "Onaylı", tone: "info" }}
        actions={actions(save, vi.fn(), print)}
        onAddLine={onAddLine}
      />
    );
    expect(
      screen.getByText(
        "Bu belge kesinleşti; değiştirilemez. Düzeltmek için iptal ya da iade belgesi kesin."
      ).tagName
    ).toBe("SPAN");
    expect(
      screen
        .getByRole("grid", { name: "Satırlar" })
        .getAttribute("aria-readonly")
    ).toBe("true");
    expect(screen.queryByRole("button", { name: "Satır ekle" })).toBeNull();
    expect(button("KaydetCtrl+S").disabled).toBe(true);
    expect(button("YazdırCtrl+P").disabled).toBe(false);
    press("s", { ctrlKey: true });
    expect(save).not.toHaveBeenCalled();
    press("p", { ctrlKey: true });
    expect(print).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should leave the first line to its form, and say when a locked one has none", () => {
    const { unmount } = renderPattern(
      <Editor lines={[]} addForm={<p>Kalem formu</p>} />
    );
    expect(screen.getByText("Kalem formu")).toBeTruthy();
    expect(screen.queryByRole("grid", { name: "Satırlar" })).toBeNull();
    expect(screen.queryByText("Henüz satır yok.")).toBeNull();
    unmount();
    renderPattern(<Editor lines={[]} isFinal addForm={<p>Kalem formu</p>} />);
    expect(screen.getByText("Henüz satır yok.")).toBeTruthy();
  });

  test("should say a final document's own sentence", () => {
    renderPattern(
      <Editor isFinal finalNote="Fatura kesildi; iade faturasıyla düzeltin." />
    );
    expect(
      screen.getByText("Fatura kesildi; iade faturasıyla düzeltin.").tagName
    ).toBe("SPAN");
    expect(
      screen.queryByText(
        "Bu belge kesinleşti; değiştirilemez. Düzeltmek için iptal ya da iade belgesi kesin."
      )
    ).toBeNull();
  });

  test("should lock its lines and leave its flow's actions to themselves", async () => {
    const save = vi.fn();
    const onAddLine = vi.fn();
    const onRemoveLine = vi.fn();
    renderPattern(
      <Editor
        lockedNote="İş emri tamamlandı; kalemleri değiştirmek için yeniden açın."
        actions={actions(save)}
        onAddLine={onAddLine}
        onRemoveLine={onRemoveLine}
        addForm={<p>Kalem formu</p>}
      />
    );
    expect(
      screen.getByText(
        "İş emri tamamlandı; kalemleri değiştirmek için yeniden açın."
      ).tagName
    ).toBe("SPAN");
    expect(
      screen.queryByText(
        "Bu belge kesinleşti; değiştirilemez. Düzeltmek için iptal ya da iade belgesi kesin."
      )
    ).toBeNull();
    expect(
      screen
        .getByRole("grid", { name: "Satırlar" })
        .getAttribute("aria-readonly")
    ).toBe("true");
    expect(screen.queryByRole("button", { name: "Satır ekle" })).toBeNull();
    expect(screen.queryByText("Kalem formu")).toBeNull();
    // The writes of the flow stay open: the lock is the lines'.
    expect(button("KaydetCtrl+S").disabled).toBe(false);
    expect(button("İptal et").disabled).toBe(true);
    press("s", { ctrlKey: true });
    expect(save).toHaveBeenCalledTimes(1);
    const first = document.querySelector<HTMLElement>(
      '[data-cell="0:1"]'
    ) as HTMLElement;
    act(() => {
      first.focus();
    });
    fireEvent.keyDown(first, { key: "Backspace", ctrlKey: true });
    expect(onRemoveLine).not.toHaveBeenCalled();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should lay out its head's fields, mute a line and a total, take its own add form", async () => {
    const onAddLine = vi.fn();
    renderPattern(
      <Editor
        header={undefined}
        headFields={[
          { label: "Müşteri", value: "Ayşe Yılmaz" },
          { label: "Plaka", value: "34 ABC 123" },
        ]}
        isLineMuted={(line) => line.id === "l2"}
        onAddLine={onAddLine}
        addForm={<p>Kalem formu</p>}
        totals={[
          { label: "Ara toplam", value: "100,00" },
          { label: "Reddedilen", value: "40,00", isMuted: true },
        ]}
      />
    );
    expect(
      [...document.querySelectorAll(".hd-document__field")].map(
        (field) => field.textContent
      )
    ).toEqual(["MüşteriAyşe Yılmaz", "Plaka34 ABC 123"]);
    expect(
      [
        ...document.querySelectorAll(".hd-grid__row:not(.hd-grid__row--head)"),
      ].map((row) => row.getAttribute("data-muted"))
    ).toEqual([null, "true"]);
    // One set of tracks for every row: the table's, each row a subgrid of it.
    expect(
      screen.getByRole("grid", { name: "Satırlar" }).style.gridTemplateColumns
    ).not.toBe("");
    expect(
      [...document.querySelectorAll<HTMLElement>(".hd-grid__row")].map(
        (row) => row.style.gridTemplateColumns
      )
    ).toEqual(["", "", ""]);
    expect(
      [...document.querySelectorAll(".hd-document__total")].map((total) =>
        total.getAttribute("data-muted")
      )
    ).toEqual([null, "true"]);
    expect(screen.getByText("Kalem formu").textContent).toBe("Kalem formu");
    expect(screen.queryByRole("button", { name: "Satır ekle" })).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw no head without its fields or content", () => {
    renderPattern(<Editor header={undefined} />);
    expect(document.querySelector(".hd-document__head")).toBeNull();
  });

  test("should offer no first line in an empty final document", () => {
    renderPattern(<Editor lines={[]} isFinal onAddLine={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Satır ekle" })).toBeNull();
  });

  test("should grey its writes while the program is read only", async () => {
    const save = vi.fn();
    const print = vi.fn();
    renderPattern(
      <ReadOnlyProvider
        notice={{
          message: "Lisansın süresi doldu; kayıtlarınız yerinde.",
          tooltip: "Program şu an yalnız okunur",
        }}
      >
        <Editor actions={actions(save, vi.fn(), print)} />
      </ReadOnlyProvider>
    );
    expect(button("KaydetCtrl+S").disabled).toBe(true);
    expect(button("YazdırCtrl+P").disabled).toBe(false);
    press("s", { ctrlKey: true });
    expect(save).not.toHaveBeenCalled();
    press("p", { ctrlKey: true });
    expect(print).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should leave a disabled action's shortcut alone", () => {
    const run = vi.fn();
    renderPattern(
      <Editor
        actions={[
          {
            id: "save",
            label: "Kaydet",
            shortcut: "Mod+S",
            run,
            isDisabled: true,
          },
        ]}
      />
    );
    expect(press("s", { ctrlKey: true })).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });

  test("should say why the engine refused the last save", async () => {
    renderPattern(<Editor problem="Stok yetersiz: Vida" />);
    expect(screen.getByRole("alert").textContent).toBe("Stok yetersiz: Vida");
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should draw its loading and failed states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderPattern(<Editor isLoading />);
    expect(screen.queryByRole("grid")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Editor error="Belge okunamadı" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
