import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { AppKitProvider, VirtualTable } from "../../lib/react";
import type { Column, RowKey, VirtualTableProps } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

type Item = { id: number; name: string; amount: number };

const itemsOf = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Ürün ${String(index + 1)}`,
    amount: (index + 1) * 10,
  }));

const COLUMNS: Column<Item>[] = [
  {
    key: "name",
    label: "Ad",
    width: "minmax(160px, 2fr)",
    sortKey: "name",
    hint: "Ürünün adı",
    render: (row) => row.name,
  },
  {
    key: "amount",
    label: "Tutar",
    width: "120px",
    align: "end",
    sortKey: "amount",
    render: (row) => String(row.amount),
  },
  {
    key: "note",
    label: "Not",
    width: "minmax(200px, 1fr)",
    align: "center",
    render: (row) => `not ${String(row.id)}`,
  },
];

const ROW_HEIGHT = 38;

/** jsdom lays nothing out: the grid's size and scroll height are given here. */
const stubLayout = ({
  height = 380,
  width = 1000,
  scrollHeight = 0,
}: { height?: number; width?: number; scrollHeight?: number } = {}): void => {
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(height);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(
    scrollHeight
  );
};

type TableOptions = Partial<VirtualTableProps<Item>>;

const table = (props: TableOptions = {}): ReactElement => (
  <VirtualTable<Item>
    label="Ürünler"
    columns={COLUMNS}
    rows={itemsOf(5)}
    rowKey={(row) => row.id}
    {...props}
  />
);

const grid = (): HTMLElement => screen.getByRole("grid", { name: "Ürünler" });

/** The rows drawn, header excluded. */
const bodyRows = (): HTMLElement[] =>
  within(grid())
    .getAllByRole("row")
    .filter((row) => row.getAttribute("aria-rowindex") !== null);

const activeName = (): string | null =>
  grid().querySelector("[data-active]")?.firstElementChild?.textContent ?? null;

/** Presses a key on the grid; true when the table took it. */
const press = (key: string, init: KeyboardEventInit = {}): boolean => {
  let wasTaken = false;
  act(() => {
    wasTaken = !fireEvent.keyDown(grid(), { key, ...init });
  });
  return wasTaken;
};

const scrollTo = (top: number): void => {
  grid().scrollTop = top;
  fireEvent.scroll(grid());
};

const footerText = (): string | null | undefined =>
  document.querySelector(".hd-table__footer span")?.textContent;

describe("VirtualTable", () => {
  test("should draw the header and a row per item with its cells", () => {
    stubLayout();
    renderUi(table({ testId: "products" }));
    expect(screen.getByTestId("products").className).toBe("hd-table");
    const headers = within(grid()).getAllByRole("columnheader");
    expect(headers.map((header) => header.textContent)).toEqual([
      "Ad",
      "Tutar",
      "Not",
    ]);
    expect(headers[0]?.getAttribute("title")).toBe("Ürünün adı");
    expect(headers[1]?.className).toBe("hd-table__cell hd-table__cell--end");
    expect(headers[2]?.className).toBe("hd-table__cell hd-table__cell--center");
    expect(headers[0]?.className).toBe("hd-table__cell hd-table__cell--start");
    expect(bodyRows().map((row) => row.textContent)).toEqual([
      "Ürün 110not 1",
      "Ürün 220not 2",
      "Ürün 330not 3",
      "Ürün 440not 4",
      "Ürün 550not 5",
    ]);
    const header = grid().querySelector(".hd-table__header") as HTMLElement;
    expect(header.style.gridTemplateColumns).toBe(
      "minmax(160px, 2fr) 120px minmax(200px, 1fr)"
    );
    expect(grid().getAttribute("aria-rowcount")).toBe("6");
    expect(grid().getAttribute("aria-busy")).toBeNull();
    expect(footerText()).toBe("5 kayıt");
    expect(bodyRows()[0]?.getAttribute("aria-selected")).toBeNull();
    expect(bodyRows()[0]?.getAttribute("aria-rowindex")).toBe("2");
  });

  test("should draw only the rows in view and those near it", () => {
    stubLayout();
    renderUi(table({ rows: itemsOf(1000) }));
    // 380px of 38px rows, and eight rows of overscan below.
    expect(bodyRows()).toHaveLength(18);
    const body = grid().querySelector('[role="rowgroup"]') as HTMLElement;
    expect(body.style.height).toBe(`${String(1000 * ROW_HEIGHT)}px`);

    scrollTo(100 * ROW_HEIGHT);
    const drawn = bodyRows();
    expect(drawn).toHaveLength(26);
    expect(drawn[0]?.getAttribute("aria-rowindex")).toBe("94");
    expect(drawn[0]?.style.transform).toBe(
      `translateY(${String(92 * ROW_HEIGHT)}px)`
    );
    expect(drawn.at(-1)?.getAttribute("aria-rowindex")).toBe("119");
  });

  describe("wider than its box", () => {
    const stuck = (): (string | null)[] =>
      within(grid())
        .queryAllByRole("columnheader")
        .filter((cell) => cell.className.includes("--stuck"))
        .map((cell) => cell.textContent);
    const more = (side: "start" | "end"): HTMLElement | null =>
      document.querySelector(`.hd-table__more--${side}`);

    test("should draw every column and keep the first one in place", () => {
      stubLayout({ width: 400 });
      renderUi(table());
      expect(within(grid()).getAllByRole("columnheader")).toHaveLength(3);
      expect(stuck()).toEqual(["Ad"]);
      const cell = bodyRows()[0]?.firstElementChild as HTMLElement;
      expect(cell.className).toContain("hd-table__cell--stuck");
      expect(cell.style.left).toBe("0px");
    });

    test("should keep the checkbox before it, the column standing beside it", () => {
      stubLayout({ width: 400 });
      renderUi(table({ selection: new Set(), onSelectionChange: () => {} }));
      expect(stuck()).toEqual(["", "Ad"]);
      expect((bodyRows()[0]?.children[1] as HTMLElement).style.left).toBe(
        "36px"
      );
    });

    test("should let everything scroll when that would take over half of the box", () => {
      stubLayout({ width: 300 });
      renderUi(table());
      expect(stuck()).toEqual([]);
    });

    test("should keep nothing in place in a table that fits, or one without columns", () => {
      stubLayout();
      const view = renderUi(table());
      expect(stuck()).toEqual([]);
      expect(more("end")).toBeNull();
      view.rerender(table({ columns: [] }));
      expect(stuck()).toEqual([]);
    });

    test.each([
      [400, 160],
      [300, 0],
    ])(
      "should lead to the columns out of view with an arrow (%i px)",
      (width, lead) => {
        stubLayout({ width });
        vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(
          function (this: Element) {
            return this.getAttribute("role") === "grid" ? 900 : 0;
          }
        );
        renderUi(table());
        const page = (width - lead) * 0.8;
        expect(more("start")).toBeNull();
        fireEvent.click(more("end") as HTMLElement);
        expect(grid().scrollLeft).toBeCloseTo(page);
        fireEvent.scroll(grid());
        fireEvent.click(more("start") as HTMLElement);
        expect(grid().scrollLeft).toBeCloseTo(0);
      }
    );
  });

  test("should set an amount apart from the words beside it", () => {
    stubLayout();
    renderUi(
      table({
        columns: [
          COLUMNS[0] as Column<Item>,
          { ...(COLUMNS[1] as Column<Item>), align: undefined, isMoney: true },
        ],
      })
    );
    const [name, amount] = [...(bodyRows()[0] as HTMLElement).children];
    expect(amount?.className).toContain("hd-table__cell--end");
    expect(amount?.className).toContain("hd-table__cell--money");
    expect(amount?.querySelector('[data-qa-kind="money"]')).not.toBeNull();
    expect(name?.querySelector("[data-qa-kind]")).toBeNull();
  });

  test("should keep its first measure without a ResizeObserver, and follow one when there is", () => {
    stubLayout({ width: 1000 });
    const callbacks: (() => void)[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe(): void {}
        disconnect(): void {
          disconnect();
        }
      }
    );
    const view = renderUi(table());
    expect(grid().querySelector(".hd-table__cell--stuck")).toBeNull();
    stubLayout({ width: 400 });
    act(() => {
      for (const callback of callbacks) callback();
    });
    expect(grid().querySelector(".hd-table__cell--stuck")).not.toBeNull();
    view.unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  describe("column widths (A03)", () => {
    /** The natural width of each column's content, and the grid's full width. */
    const stubContent = (
      natural: Record<string, number>,
      gridWidth = 0
    ): void => {
      vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(
        function (this: Element) {
          if (this.getAttribute("role") === "grid") return gridWidth;
          const key = (this as HTMLElement).dataset.column;
          return key === undefined ? 0 : (natural[key] ?? 0);
        }
      );
    };
    const header = (): HTMLElement =>
      grid().querySelector(".hd-table__header") as HTMLElement;
    const frame = (): HTMLElement =>
      document.querySelector(".hd-table__frame") as HTMLElement;

    test("should widen a column to its header and widest drawn cell, at most 320px", () => {
      stubLayout({ width: 1000 });
      stubContent({ name: 249, note: 900 });
      renderUi(
        table({
          sort: { key: "name", direction: "asc" },
          onSort: () => undefined,
        })
      );
      // 249 + 1 (rounding) + 15 (the sort arrow of a sortable header); the note stops at 320.
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(265px, 2fr) 120px minmax(320px, 1fr)"
      );
      const body = grid().querySelector('[role="rowgroup"]') as HTMLElement;
      expect(header().style.minWidth).toBe("705px");
      expect(body.style.minWidth).toBe("705px");
      // Every cell's content sits in its own box: the ellipsis and the measure are its.
      const cell = bodyRows()[0]?.querySelector(
        '[role="gridcell"]'
      ) as HTMLElement;
      expect(cell.firstElementChild?.className).toBe("hd-table__content");
    });

    test("should count the cell padding, a rem track and an unsortable header", () => {
      const style = document.createElement("style");
      style.textContent =
        "html { font-size: 20px } .hd-table__cell { padding-left: 12px; padding-right: 12px }";
      document.head.append(style);
      stubLayout({ width: 1000 });
      stubContent({ amount: 150 });
      renderUi(
        table({
          columns: [
            { ...(COLUMNS[0] as Column<Item>), width: "minmax(8rem, 2fr)" },
            { ...(COLUMNS[1] as Column<Item>), width: "1fr" },
          ],
        })
      );
      // 8rem at a 20px root is 160px; 150 + 1 + 24 of padding, no arrow without onSort.
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(8rem, 2fr) minmax(175px, 1fr)"
      );
      expect(header().style.minWidth).toBe("335px");
      style.remove();
    });

    test("should take a 16px rem and no padding when the styles say nothing", () => {
      stubLayout({ width: 1000 });
      stubContent({ amount: 150 });
      vi.spyOn(window, "getComputedStyle").mockReturnValue({
        fontSize: "",
        paddingLeft: "",
        paddingRight: "",
        getPropertyValue: () => "",
      } as unknown as CSSStyleDeclaration);
      renderUi(
        table({
          columns: [
            { ...(COLUMNS[0] as Column<Item>), width: "minmax(10rem, 2fr)" },
            { ...(COLUMNS[1] as Column<Item>), width: "1fr" },
          ],
        })
      );
      expect(header().style.minWidth).toBe("311px");
    });

    test("should keep a column's width when its wide rows scroll away", () => {
      stubLayout({ width: 1000 });
      stubContent({ name: 299 });
      renderUi(table());
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(300px, 2fr) 120px minmax(200px, 1fr)"
      );
      stubContent({ name: 100 });
      scrollTo(ROW_HEIGHT);
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(300px, 2fr) 120px minmax(200px, 1fr)"
      );
    });

    test("should measure new rows and new columns afresh", () => {
      stubLayout({ width: 1000 });
      // A reference's id first, its name once read: the id's width must not stay.
      stubContent({ name: 299 });
      const view = renderUi(table());
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(300px, 2fr) 120px minmax(200px, 1fr)"
      );
      stubContent({ name: 179 });
      view.rerender(table({ rows: itemsOf(5) }));
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(180px, 2fr) 120px minmax(200px, 1fr)"
      );
      stubContent({ name: 99 });
      view.rerender(table({ columns: [...COLUMNS] }));
      expect(header().style.gridTemplateColumns).toBe(
        "minmax(160px, 2fr) 120px minmax(200px, 1fr)"
      );
    });

    test("should scroll sideways once a column's content makes the table too wide", () => {
      // 160 + 120 + 200 = 480 fit 620; the name's content makes it 301 + 120 + 200.
      stubLayout({ width: 620 });
      const view = renderUi(table());
      expect(grid().querySelector(".hd-table__cell--stuck")).toBeNull();
      stubContent({ name: 300 });
      view.rerender(table({ rows: itemsOf(5) }));
      expect(grid().querySelector(".hd-table__cell--stuck")).not.toBeNull();
    });

    test("should show a shadow on each side that has columns scrolled out of view", () => {
      stubLayout({ width: 400 });
      stubContent({}, 600);
      renderUi(table());
      expect(frame().className).toBe("hd-table__frame hd-table__frame--end");
      act(() => {
        grid().scrollLeft = 100;
        fireEvent.scroll(grid());
      });
      expect(frame().className).toBe(
        "hd-table__frame hd-table__frame--start hd-table__frame--end"
      );
      act(() => {
        grid().scrollLeft = 200;
        fireEvent.scroll(grid());
      });
      expect(frame().className).toBe("hd-table__frame hd-table__frame--start");
      scrollTo(ROW_HEIGHT);
      expect(frame().className).toBe("hd-table__frame hd-table__frame--start");
    });

    test("should measure nothing without a column", () => {
      stubLayout();
      stubContent({}, 0);
      renderUi(table({ columns: [] }));
      expect(header().style.gridTemplateColumns).toBe("");
      expect(frame().className).toBe("hd-table__frame");
    });
  });

  describe("keyboard", () => {
    test.each([
      ["ArrowDown", 0, "Ürün 2"],
      ["ArrowUp", 5, "Ürün 5"],
      ["ArrowUp", 0, "Ürün 1"],
      ["PageDown", 0, "Ürün 10"],
      ["PageUp", 15, "Ürün 7"],
      ["PageUp", 3, "Ürün 1"],
      ["Home", 15, "Ürün 1"],
      ["End", 0, "Ürün 40"],
      ["ArrowDown", 39, "Ürün 40"],
    ])(
      "should move the cursor on %s from row %i to %s",
      (key, from, expected) => {
        stubLayout();
        const onActiveChange = vi.fn();
        renderUi(
          table({
            rows: itemsOf(40),
            activeKey: from + 1,
            onActiveChange,
          })
        );
        scrollTo(Math.max(0, from - 5) * ROW_HEIGHT);
        expect(press(key)).toBe(true);
        expect(onActiveChange).toHaveBeenLastCalledWith(
          expect.objectContaining({ name: expected })
        );
      }
    );

    test("should page by one row in a view shorter than two rows", () => {
      stubLayout({ height: 40 });
      const onActiveChange = vi.fn();
      renderUi(table({ onActiveChange }));
      press("PageDown");
      expect(onActiveChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 2 })
      );
    });

    test("should keep the cursor's row in view below the sticky header", () => {
      stubLayout();
      renderUi(table({ rows: itemsOf(100) }));
      press("PageDown");
      // Row 9 ends at 380px, under the 38px header: the view scrolls by that header.
      expect(grid().scrollTop).toBe(9 * ROW_HEIGHT + 2 * ROW_HEIGHT - 380);
      press("ArrowUp");
      expect(grid().scrollTop).toBe(9 * ROW_HEIGHT + 2 * ROW_HEIGHT - 380);
      press("Home");
      expect(grid().scrollTop).toBe(0);
    });

    test("should open the row under the cursor on Enter and on a double click", () => {
      stubLayout();
      const onOpen = vi.fn();
      renderUi(table({ onOpen }));
      press("ArrowDown");
      expect(press("Enter")).toBe(true);
      expect(onOpen).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 2 })
      );
      fireEvent.doubleClick(bodyRows()[3] as HTMLElement);
      expect(onOpen).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 4 })
      );
      expect(onOpen).toHaveBeenCalledTimes(2);
    });

    test("should take Enter and a double click without an open action", () => {
      stubLayout();
      renderUi(table());
      expect(press("Enter")).toBe(true);
      fireEvent.doubleClick(bodyRows()[0] as HTMLElement);
      expect(activeName()).toBe("Ürün 1");
    });

    test.each([
      [" ", {}],
      ["a", { ctrlKey: true }],
      ["Escape", {}],
      ["x", {}],
    ])(
      "should leave %j alone without a selection",
      (key, init: KeyboardEventInit) => {
        stubLayout();
        renderUi(table());
        expect(press(key, init)).toBe(false);
      }
    );

    test("should do nothing on an empty table", () => {
      stubLayout();
      const onOpen = vi.fn();
      renderUi(table({ rows: [], onOpen }));
      expect(press("Enter")).toBe(false);
      expect(press("ArrowDown")).toBe(false);
      expect(onOpen).not.toHaveBeenCalled();
    });
  });

  describe("selection", () => {
    const selectable = (
      selection: ReadonlySet<RowKey>,
      onSelectionChange: (next: Set<RowKey>) => void,
      props: TableOptions = {}
    ): ReactElement => table({ selection, onSelectionChange, ...props });

    test("should toggle the cursor's row on Space", () => {
      stubLayout();
      const change = vi.fn();
      const view = renderUi(selectable(new Set(), change));
      press("ArrowDown");
      expect(press(" ")).toBe(true);
      expect([...(change.mock.calls[0]?.[0] as Set<RowKey>)]).toEqual([2]);
      view.rerender(selectable(new Set([2, 3]), change));
      press(" ");
      expect([...(change.mock.calls[1]?.[0] as Set<RowKey>)]).toEqual([3]);
    });

    test.each([
      ["⌘A", { key: "a", metaKey: true }],
      ["Ctrl+A", { key: "a", ctrlKey: true }],
      ["Ctrl+Shift+A", { key: "A", ctrlKey: true, shiftKey: true }],
    ])("should select every row on %s", (_, { key, ...init }) => {
      stubLayout();
      const change = vi.fn();
      renderUi(selectable(new Set(), change));
      expect(press(key, init)).toBe(true);
      expect([...(change.mock.calls[0]?.[0] as Set<RowKey>)]).toEqual([
        1, 2, 3, 4, 5,
      ]);
    });

    test("should type a plain A", () => {
      stubLayout();
      const change = vi.fn();
      renderUi(selectable(new Set(), change));
      expect(press("a")).toBe(false);
      expect(change).not.toHaveBeenCalled();
    });

    test("should clear the selection on Escape, and leave Escape alone with none", () => {
      stubLayout();
      const change = vi.fn();
      const view = renderUi(selectable(new Set(), change));
      expect(press("Escape")).toBe(false);
      expect(change).not.toHaveBeenCalled();
      view.rerender(selectable(new Set([1]), change));
      expect(press("Escape")).toBe(true);
      expect((change.mock.calls[0]?.[0] as Set<RowKey>).size).toBe(0);
    });

    test("should draw checkboxes, mark the selected rows and count them", () => {
      stubLayout();
      const change = vi.fn();
      renderUi(selectable(new Set([2]), change, { total: 50 }));
      const rows = bodyRows();
      expect(rows[1]?.getAttribute("aria-selected")).toBe("true");
      expect(rows[1]?.className).toBe("hd-table__row hd-table__row--selected");
      expect(rows[0]?.getAttribute("aria-selected")).toBe("false");
      expect(footerText()).toBe("1 seçili · 5 / 50 kayıt");
      const header = grid().querySelector(".hd-table__header") as HTMLElement;
      expect(header.style.gridTemplateColumns).toBe(
        "36px minmax(160px, 2fr) 120px minmax(200px, 1fr)"
      );
    });

    test("should toggle a row by its checkbox without moving the cursor", () => {
      stubLayout();
      const change = vi.fn();
      renderUi(selectable(new Set([2]), change));
      const boxes = screen.getAllByRole("checkbox", { name: "Seç" });
      fireEvent.click(boxes[2] as HTMLElement);
      expect([...(change.mock.calls[0]?.[0] as Set<RowKey>)]).toEqual([2, 3]);
      expect(grid().querySelector("[data-active]")?.textContent).toContain(
        "Ürün 1"
      );
      fireEvent.click(boxes[1] as HTMLElement);
      expect([...(change.mock.calls[1]?.[0] as Set<RowKey>)]).toEqual([]);
    });

    test("should select every row, or none, from the header", () => {
      stubLayout();
      const change = vi.fn();
      const view = renderUi(selectable(new Set([1]), change));
      const all = (): HTMLInputElement =>
        screen.getByRole("checkbox", { name: "Tümünü seç" });
      expect(all().checked).toBe(false);
      fireEvent.click(all());
      expect([...(change.mock.calls[0]?.[0] as Set<RowKey>)]).toEqual([
        1, 2, 3, 4, 5,
      ]);
      view.rerender(selectable(new Set([1, 2, 3, 4, 5]), change));
      expect(all().checked).toBe(true);
      fireEvent.click(all());
      expect((change.mock.calls[1]?.[0] as Set<RowKey>).size).toBe(0);
    });

    test("should leave the header box unchecked on an empty table", () => {
      stubLayout();
      renderUi(selectable(new Set(), vi.fn(), { rows: [] }));
      expect(
        screen.getByRole<HTMLInputElement>("checkbox", { name: "Tümünü seç" })
          .checked
      ).toBe(false);
      const cell = within(grid()).getByRole("gridcell");
      expect(cell.getAttribute("aria-colspan")).toBe("4");
    });

    test("should draw no checkboxes for a selection it cannot change", () => {
      stubLayout();
      renderUi(table({ selection: new Set([1]) }));
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(footerText()).toBe("5 kayıt");
    });
  });

  describe("cursor", () => {
    test("should tell the row under the cursor once per row", () => {
      stubLayout();
      const onActiveChange = vi.fn();
      const rows = itemsOf(5);
      const view = renderUi(table({ rows, onActiveChange }));
      expect(onActiveChange).toHaveBeenCalledTimes(1);
      expect(onActiveChange).toHaveBeenLastCalledWith(rows[0]);
      // A new array with the same row under the cursor tells nothing.
      view.rerender(table({ rows: [...rows], onActiveChange }));
      expect(onActiveChange).toHaveBeenCalledTimes(1);
      fireEvent.click(bodyRows()[2] as HTMLElement);
      expect(onActiveChange).toHaveBeenCalledTimes(2);
      expect(onActiveChange).toHaveBeenLastCalledWith(rows[2]);
      expect(activeName()).toBe("Ürün 3");
    });

    test("should tell the latest callback", () => {
      stubLayout();
      const first = vi.fn();
      const second = vi.fn();
      const view = renderUi(table({ onActiveChange: first }));
      view.rerender(table({ onActiveChange: second }));
      press("ArrowDown");
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
    });

    test("should put the cursor on the wanted row, now and when it arrives", () => {
      stubLayout();
      const view = renderUi(table({ activeKey: 3 }));
      expect(activeName()).toBe("Ürün 3");
      view.rerender(table({ activeKey: 5 }));
      expect(activeName()).toBe("Ürün 5");
      // A key not among the rows leaves the cursor where it is.
      view.rerender(table({ activeKey: 9 }));
      expect(activeName()).toBe("Ürün 5");
      view.rerender(table({ activeKey: 9, rows: itemsOf(10) }));
      expect(activeName()).toBe("Ürün 9");
      view.rerender(table({ activeKey: null, rows: itemsOf(10) }));
      expect(activeName()).toBe("Ürün 9");
    });

    test("should keep the cursor on the last row of a shorter list", () => {
      stubLayout();
      const view = renderUi(table({ rows: itemsOf(10), activeKey: 9 }));
      view.rerender(table({ rows: itemsOf(4), activeKey: 9 }));
      expect(activeName()).toBe("Ürün 4");
    });
  });

  describe("sorting", () => {
    test.each([
      ["a column at the start, unsorted", "Ad", undefined, "name", "asc"],
      ["a number column, unsorted", "Tutar", undefined, "amount", "desc"],
      [
        "a column sorted ascending",
        "Ad",
        { key: "name", direction: "asc" } as const,
        "name",
        "desc",
      ],
      [
        "a column sorted descending",
        "Ad",
        { key: "name", direction: "desc" } as const,
        "name",
        "asc",
      ],
      [
        "a column while another is sorted",
        "Ad",
        { key: "amount", direction: "asc" } as const,
        "name",
        "asc",
      ],
    ])("should ask the next sort of %s", (_, name, sort, key, direction) => {
      stubLayout();
      const onSort = vi.fn();
      renderUi(table({ sort, onSort }));
      fireEvent.click(screen.getByRole("button", { name }));
      expect(onSort).toHaveBeenCalledWith({ key, direction });
    });

    test("should mark the sorted column and its direction", () => {
      stubLayout();
      const view = renderUi(
        table({ sort: { key: "name", direction: "asc" }, onSort: vi.fn() })
      );
      const headerOf = (name: string): HTMLElement =>
        within(grid())
          .getAllByRole("columnheader")
          .find((header) => header.textContent === name) as HTMLElement;
      expect(headerOf("Ad").getAttribute("aria-sort")).toBe("ascending");
      expect(headerOf("Ad").querySelector(".bi-arrow-up")).not.toBeNull();
      expect(headerOf("Tutar").getAttribute("aria-sort")).toBeNull();
      view.rerender(
        table({ sort: { key: "name", direction: "desc" }, onSort: vi.fn() })
      );
      expect(headerOf("Ad").getAttribute("aria-sort")).toBe("descending");
      expect(headerOf("Ad").querySelector(".bi-arrow-down")).not.toBeNull();
    });

    test("should draw no sort buttons for an unsortable column or without onSort", () => {
      stubLayout();
      const view = renderUi(table({ onSort: vi.fn() }));
      expect(
        within(grid())
          .getAllByRole("button")
          .map((button) => button.textContent)
      ).toEqual(["Ad", "Tutar"]);
      view.rerender(table({ sort: { key: "name", direction: "asc" } }));
      expect(within(grid()).queryAllByRole("button")).toEqual([]);
    });
  });

  describe("paging", () => {
    test("should ask for the next page near the end of the rows", () => {
      stubLayout({ scrollHeight: 101 * ROW_HEIGHT });
      const onEndReached = vi.fn();
      renderUi(table({ rows: itemsOf(100), total: 1000, onEndReached }));
      expect(onEndReached).not.toHaveBeenCalled();
      // Twenty rows before the end: 3838 − 760 − 380.
      scrollTo(2698);
      expect(onEndReached).not.toHaveBeenCalled();
      scrollTo(2699);
      expect(onEndReached).toHaveBeenCalledTimes(1);
    });

    test.each([
      ["every row is loaded", { total: 100 }],
      ["no more follow", { total: 1000, hasMore: false }],
      ["the count is unknown", {}],
    ])("should ask nothing on a scroll when %s", (_, props: TableOptions) => {
      stubLayout({ scrollHeight: 101 * ROW_HEIGHT });
      const onEndReached = vi.fn();
      renderUi(table({ rows: itemsOf(100), onEndReached, ...props }));
      scrollTo(3000);
      expect(onEndReached).not.toHaveBeenCalled();
    });

    test("should scroll without onEndReached", () => {
      stubLayout({ scrollHeight: 101 * ROW_HEIGHT });
      renderUi(table({ rows: itemsOf(100), hasMore: true }));
      scrollTo(3000);
      expect(bodyRows()[0]?.getAttribute("aria-rowindex")).toBe("72");
    });

    test("should ask once per number of rows while the rows do not fill the view", () => {
      stubLayout();
      const first = vi.fn();
      const second = vi.fn();
      const view = renderUi(
        table({ rows: itemsOf(5), hasMore: true, onEndReached: first })
      );
      expect(first).toHaveBeenCalledTimes(1);
      view.rerender(
        table({ rows: itemsOf(5), hasMore: true, onEndReached: second })
      );
      expect(second).not.toHaveBeenCalled();
      view.rerender(
        table({ rows: itemsOf(9), hasMore: true, onEndReached: second })
      );
      expect(second).toHaveBeenCalledTimes(1);
      // Ten rows and the header fill 380px: the scroll asks from here.
      view.rerender(
        table({ rows: itemsOf(10), hasMore: true, onEndReached: second })
      );
      expect(second).toHaveBeenCalledTimes(1);
    });

    test.each([
      ["while loading", { isLoading: true }],
      ["with no rows yet", { rows: [] }],
      ["when no more follow", { hasMore: false }],
    ])("should not ask for a page %s", (_, props: TableOptions) => {
      stubLayout();
      const onEndReached = vi.fn();
      renderUi(
        table({ rows: itemsOf(5), hasMore: true, onEndReached, ...props })
      );
      expect(onEndReached).not.toHaveBeenCalled();
    });

    test("should count an open-ended list with a plus", () => {
      stubLayout();
      renderUi(table({ rows: itemsOf(5), hasMore: true }));
      expect(grid().getAttribute("aria-rowcount")).toBe("-1");
      expect(footerText()).toBe("5+ kayıt");
    });

    test("should count against the total in the Turkish way", () => {
      stubLayout();
      renderUi(table({ rows: itemsOf(5), total: 12000 }));
      expect(grid().getAttribute("aria-rowcount")).toBe("12001");
      expect(footerText()).toBe("5 / 12.000 kayıt");
    });

    test("should say a count that stopped as so many and more (8.5)", () => {
      stubLayout();
      const onEndReached = vi.fn();
      const capped = { total: 10_000, isTotalCapped: true, onEndReached };
      const { rerender } = renderUi(table({ rows: itemsOf(5), ...capped }));
      expect(grid().getAttribute("aria-rowcount")).toBe("-1");
      expect(footerText()).toBe("5 / 10.000+ kayıt");
      // Without `hasMore` a stopped count means more rows follow.
      expect(onEndReached).toHaveBeenCalled();
      // The rows went past where the count stopped, then ended.
      const past = { ...capped, total: 5 };
      rerender(table({ rows: itemsOf(6), ...past, hasMore: true }));
      expect(footerText()).toBe("6+ kayıt");
      rerender(table({ rows: itemsOf(6), ...past, hasMore: false }));
      expect(footerText()).toBe("6 kayıt");
    });

    test("should count in the provider's locale", () => {
      stubLayout();
      renderUi(
        <AppKitProvider locale="en-US">
          {table({ rows: itemsOf(5), total: 12000 })}
        </AppKitProvider>
      );
      expect(footerText()).toBe("5 / 12,000 kayıt");
    });
  });

  describe("states", () => {
    test("should say the list failed, with its reason and a retry", () => {
      stubLayout();
      const onRetry = vi.fn();
      renderUi(
        table({ rows: [], error: "Bağlantı koptu.", onRetry, isLoading: true })
      );
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe(
        "Liste yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin. Bağlantı koptu.Yeniden dene"
      );
      fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
      expect(onRetry).toHaveBeenCalledTimes(1);
      expect(
        within(grid()).getByRole("gridcell").getAttribute("aria-colspan")
      ).toBe("3");
      expect(grid().getAttribute("aria-busy")).toBe("true");
      expect(document.querySelector(".hd-table__footer")).toBeNull();
    });

    test.each([
      ["an empty reason", ""],
      [
        "the list's own sentence",
        "Liste yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin.",
      ],
      [
        "the general sentence",
        "İşlem tamamlanamadı; kayıtlarınız değişmedi. Yeniden deneyin; sürerse programı kapatıp açın.",
      ],
    ])("should not repeat %s", (_, error) => {
      stubLayout();
      renderUi(table({ rows: [], error }));
      expect(screen.getByRole("alert").textContent).toBe(
        "Liste yüklenemedi; kayıtlarınız yerinde. Yeniden deneyin."
      );
      expect(screen.queryByRole("button")).toBeNull();
    });

    test("should retry through the provider's reloadAll", () => {
      stubLayout();
      const reloadAll = vi.fn();
      renderUi(
        <AppKitProvider reloadAll={reloadAll}>
          {table({ rows: [], error: "x" })}
        </AppKitProvider>
      );
      fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
      expect(reloadAll).toHaveBeenCalledTimes(1);
    });

    test("should keep the rows it has when a later page failed", () => {
      stubLayout();
      renderUi(table({ error: "Bağlantı koptu." }));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(bodyRows()).toHaveLength(5);
    });

    test("should show a skeleton while the first rows load", () => {
      stubLayout();
      renderUi(table({ rows: [], isLoading: true }));
      const skeleton = grid().querySelector(".hd-table__skeleton");
      expect(skeleton?.getAttribute("aria-busy")).toBe("true");
      expect(skeleton?.childElementCount).toBe(8);
    });

    test("should keep the rows on screen while more load", () => {
      stubLayout();
      renderUi(table({ isLoading: true }));
      expect(grid().querySelector(".hd-table__skeleton")).toBeNull();
      expect(bodyRows()).toHaveLength(5);
    });

    test("should say there are no records, or what the program says", () => {
      stubLayout();
      const view = renderUi(table({ rows: [] }));
      expect(within(grid()).getByRole("gridcell").textContent).toBe(
        "Kayıt yok"
      );
      expect(document.querySelector(".hd-table__footer")).toBeNull();
      view.rerender(
        table({
          rows: [],
          empty: {
            title: "Henüz ürün yok",
            description: "İlk ürünü ekleyin.",
            action: <button type="button">Ürün ekle</button>,
          },
          footer: <span>Toplam değer: 0</span>,
        })
      );
      const cell = within(grid()).getByRole("gridcell");
      expect(cell.textContent).toContain("Henüz ürün yok");
      expect(cell.textContent).toContain("İlk ürünü ekleyin.");
      expect(within(cell).getByRole("button").textContent).toBe("Ürün ekle");
      expect(document.querySelector(".hd-table__footer")?.textContent).toBe(
        "0 kayıtToplam değer: 0"
      );
    });

    test("should tint rows by their tone", () => {
      stubLayout();
      const tones = ["warning", "danger", "muted", null] as const;
      renderUi(
        table({
          rows: itemsOf(4),
          rowTone: (row) => tones[row.id - 1] ?? null,
        })
      );
      expect(bodyRows().map((row) => row.className)).toEqual([
        "hd-table__row hd-table__row--warning",
        "hd-table__row hd-table__row--danger",
        "hd-table__row hd-table__row--muted",
        "hd-table__row",
      ]);
    });

    test("should size rows by rowHeight", () => {
      stubLayout();
      renderUi(table({ rowHeight: 50 }));
      const row = bodyRows()[1] as HTMLElement;
      expect(row.style.height).toBe("50px");
      expect(row.style.transform).toBe("translateY(50px)");
    });
  });

  test.each([
    [
      "rows, sorted and selected",
      (): ReactElement =>
        table({
          sort: { key: "name", direction: "asc" },
          onSort: () => undefined,
          selection: new Set([2]),
          onSelectionChange: () => undefined,
          rowTone: (row) => (row.id === 1 ? "warning" : null),
          footer: <span>Toplam değer: 150</span>,
        }),
    ],
    [
      "the first load",
      (): ReactElement => table({ rows: [], isLoading: true }),
    ],
    [
      "a failure",
      (): ReactElement =>
        table({ rows: [], error: "Bağlantı koptu.", onRetry: () => undefined }),
    ],
    [
      "no records",
      (): ReactElement =>
        table({
          rows: [],
          selection: new Set(),
          onSelectionChange: () => undefined,
        }),
    ],
  ])("should pass axe in both themes with %s", async (_, make) => {
    stubLayout();
    // A list is always drawn inside the shell's <main>.
    renderUi(<main>{make()}</main>);
    expect(await violationsInBothThemes()).toEqual([]);
  });
});
