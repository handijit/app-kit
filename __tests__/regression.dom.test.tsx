import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  Comparison,
  EditableGrid,
  GlobalSearch,
  SalesRegister,
  useCommandPalette,
} from "../lib/react";
import type { GridColumn } from "../lib/react";
import { renderPattern } from "./patterns/support";
import { PRODUCT } from "./records/support/products";
import {
  cellOf,
  clearToasts,
  ctrl,
  flush,
  grid,
  menuButton,
  setup,
  T,
} from "./records/support/screen";

type Line = { id: string; score: string; note: string };

const LINES: Line[] = [{ id: "l1", score: "80", note: "" }];

const COLUMNS: GridColumn<Line>[] = [
  {
    key: "score",
    label: "Puan",
    width: "1fr",
    render: (line) => line.score,
    edit: {
      text: (line) => line.score,
      parse: (text) =>
        text === "" ? { error: "Puan zorunlu" } : { value: text },
    },
  },
  {
    key: "note",
    label: "Not",
    width: "1fr",
    render: (line) => line.note,
    edit: { text: (line) => line.note, parse: (text) => ({ value: text }) },
  },
];

/** A screen that draws its values in its own render, as a program does. */
const PriceConflict = ({
  mine,
  saved,
}: Record<string, number>): ReactElement => (
  <Comparison
    label="Fiyat"
    fields={[{ key: "price", label: "Fiyat" }]}
    sides={[
      { id: "mine", title: "Sizin", values: { price: <b>{mine}</b> } },
      { id: "saved", title: "Kayıttaki", values: { price: <b>{saved}</b> } },
    ]}
  />
);

const cell = (row: number, col: number): HTMLElement =>
  document.querySelector(
    `[data-cell="${String(row)}:${String(col)}"]`
  ) as HTMLElement;

// Each test is named after a fault the 0.5.0 archive had, and fails when its fix is reverted.
describe("1.0.0", () => {
  describe("patterns", () => {
    test("EditableGrid dropped the value typed into an editor that a refused Delete opened after an edit closed by a key", async () => {
      const onChange = vi.fn();
      renderPattern(
        <EditableGrid<Line>
          label="Satırlar"
          columns={COLUMNS}
          rows={LINES}
          rowKey={(line) => line.id}
          onChange={onChange}
        />
      );
      // An edit closed by Enter: its editor leaves without a blur.
      fireEvent.click(cell(0, 1));
      cell(0, 1).focus();
      fireEvent.keyDown(cell(0, 1), { key: "a" });
      fireEvent.keyDown(document.activeElement as Element, { key: "Enter" });
      // Delete on a cell that refuses to be emptied opens its editor with the reason.
      fireEvent.click(cell(0, 0));
      cell(0, 0).focus();
      fireEvent.keyDown(cell(0, 0), { key: "Delete" });
      const editor = document.querySelector<HTMLInputElement>(
        ".hd-grid__editor"
      ) as HTMLInputElement;
      fireEvent.change(editor, { target: { value: "50" } });
      fireEvent.blur(editor);
      await act(async () => {
        await Promise.resolve();
      });
      expect(onChange).toHaveBeenLastCalledWith([
        { row: LINES[0], rowKey: "l1", columnKey: "score", value: "50" },
      ]);
    });

    test("Comparison threw on a value that is an element drawn in a component's render", () => {
      const row = (): HTMLElement =>
        screen.getAllByRole("row")[1] as HTMLElement;
      const { rerender } = renderPattern(
        <PriceConflict mine={10} saved={12} />
      );
      expect(row().textContent).toBe("Fiyatfarklı1012");
      expect(row().getAttribute("data-differs")).toBe("true");
      rerender(<PriceConflict mine={12} saved={12} />);
      expect(row().textContent).toBe("Fiyat1212");
      expect(row().getAttribute("data-differs")).toBeNull();
    });
  });

  describe("records", () => {
    afterEach(clearToasts);

    // engine-kit 1.0 orders a list by its sortable columns, never by a `ref` field: a query sorted
    // by one is refused, and the list showed that refusal instead of rows.
    test("should not offer to sort by a reference column", async () => {
      const { products } = setup();
      await cellOf("Ayran");
      const header = screen.getByRole("columnheader", { name: "Tedarikçi" });
      expect(within(header).queryByRole("button")).toBeNull();
      fireEvent.click(header);
      expect(products.calls.list).not.toHaveBeenCalledWith(
        expect.objectContaining({
          sort: expect.objectContaining({ field: "supplier" }),
        })
      );
    });

    // engine-kit 1.0 prints the list only when the definition says `print.list: true`; the screen
    // offered it (and ⌘P asked for it) whenever `list` was left out, and main refused.
    test("should not print the list of a record whose print leaves the list out", async () => {
      const { products } = setup(
        {
          definition: {
            ...PRODUCT,
            print: { detail: { template: "product" } },
          },
        },
        []
      );
      await screen.findByText(T.list.emptyTitle("ürünü"));
      grid().focus();
      ctrl("p");
      await flush();
      expect(products.calls.print).not.toHaveBeenCalled();
    });

    test("should not offer to print the list of a record whose print leaves the list out", async () => {
      setup({
        definition: { ...PRODUCT, print: { detail: { template: "product" } } },
      });
      await cellOf("Ayran");
      fireEvent.click(menuButton(T.print.menu));
      expect(
        screen.getAllByRole("menuitem").map((item) => item.textContent)
      ).toEqual([T.print.detail]);
    });

    // engine-kit 1.0 declares the bulk-remove channel only for `bulk.remove: true`; deleting several
    // rows of any other record called a channel the program does not have.
    test("should delete several rows one by one when the record declares no bulk delete", async () => {
      const { products } = setup({
        definition: { ...PRODUCT, bulk: { update: ["active"] } },
      });
      await cellOf("Ayran");
      grid().focus();
      fireEvent.keyDown(grid(), { key: "a", ctrlKey: true });
      fireEvent.keyDown(grid(), { key: "Delete" });
      await flush();
      expect(products.calls.bulkRemove).not.toHaveBeenCalled();
      expect(products.calls.remove).toHaveBeenCalledTimes(2);
      expect(screen.getByText(T.remove.doneMany("2"))).toBeTruthy();
    });
  });

  describe("behaviours", () => {
    // A lock closed nothing: the palette came back open, with the words typed before the lock.
    test("should not reopen a palette a block closed", () => {
      const { result, rerender } = renderHook(
        ({ isBlocked }: { isBlocked: boolean }) =>
          useCommandPalette({ isBlocked }),
        { initialProps: { isBlocked: false } }
      );
      act(() => result.current.open());
      const before = result.current.paletteKey;
      rerender({ isBlocked: true });
      rerender({ isBlocked: false });
      expect(result.current.isOpen).toBe(false);
      expect(result.current.paletteKey).toBe(before + 1);
    });

    // Enter on a scan bar of blanks searched for an empty code.
    test("should not scan a bar of blanks", async () => {
      const onScan = vi.fn(() => true);
      renderPattern(
        <SalesRegister
          lines={[]}
          totals={[]}
          onScan={onScan}
          onQuantityChange={vi.fn()}
          onRemove={vi.fn()}
          payments={[]}
        />
      );
      const bar = screen.getByRole("textbox");
      fireEvent.change(bar, { target: { value: "   " } });
      fireEvent.keyDown(bar, { key: "Enter" });
      // The scan is asked after the current task.
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(onScan).not.toHaveBeenCalled();
    });
  });

  describe("shell", () => {
    // A screen's own key (the record list's ⌘F) was taken by the global search box even after
    // the screen had handled it. The box now answers Ctrl+K (⌘K) only, and yields that too.
    test("should leave a key the screen took to the screen", () => {
      render(
        <div>
          <GlobalSearch search={async () => []} onOpen={() => undefined} />
          <div
            onKeyDown={(event) => {
              if (event.key === "k" && event.ctrlKey) event.preventDefault();
            }}
          >
            <button type="button">Liste</button>
          </div>
        </div>
      );
      const list = screen.getByRole("button", { name: "Liste" });
      list.focus();
      fireEvent.keyDown(list, { key: "k", code: "KeyK", ctrlKey: true });
      expect(document.activeElement).toBe(list);
      fireEvent.keyDown(document.body, {
        key: "f",
        code: "KeyF",
        ctrlKey: true,
      });
      expect(document.activeElement).toBe(list);
      fireEvent.keyDown(document.body, {
        key: "k",
        code: "KeyK",
        ctrlKey: true,
      });
      expect(document.activeElement).toBe(
        screen.getByRole("combobox", { name: "Ara" })
      );
    });
  });
});
