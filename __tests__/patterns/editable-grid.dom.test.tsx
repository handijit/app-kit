import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  DocumentEditor,
  EditableGrid,
  ReadOnlyProvider,
  useShortcuts,
  Wizard,
} from "../../lib/react";
import type {
  CellParse,
  EditableGridProps,
  GridChange,
  GridColumn,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

type Result = {
  id: string;
  name: string;
  score: number | null;
  note: string;
  locked?: boolean;
};

const RESULTS: Result[] = [
  { id: "r1", name: "Ayşe", score: 80, note: "" },
  { id: "r2", name: "Mehmet", score: null, note: "geç" },
  { id: "r3", name: "Zeynep", score: 95, note: "", locked: true },
];

const parseScore = (text: string): CellParse =>
  /^(100|\d{1,2})?$/.test(text)
    ? { value: text === "" ? null : Number(text) }
    : { error: "0 ile 100 arası" };

const COLUMNS: GridColumn<Result>[] = [
  {
    key: "name",
    label: "Öğrenci",
    width: "1fr",
    isRowHeader: true,
    render: (row) => row.name,
    // A row header is never edited, even with an editor.
    edit: { text: (row) => row.name, parse: (text) => ({ value: text }) },
  },
  {
    key: "score",
    label: "Puan",
    width: "90px",
    align: "end",
    render: (row) => (row.score === null ? "" : String(row.score)),
    edit: {
      text: (row) => (row.score === null ? "" : String(row.score)),
      parse: parseScore,
      isDisabled: (row) => row.locked === true,
    },
    total: "Ort. 87,5",
  },
  {
    key: "note",
    label: "Not",
    width: "1fr",
    align: "center",
    render: (row) => row.note,
    edit: { text: (row) => row.note, parse: (text) => ({ value: text }) },
  },
  {
    key: "class",
    label: "Sınıf",
    width: "60px",
    render: () => "9-A",
  },
];

type Props = Partial<EditableGridProps<Result>> & {
  /** Rejects every change with this cause. */
  reject?: unknown;
};

/** A results sheet that keeps its rows, as a program does. */
const Sheet = ({
  reject,
  onChange,
  onAddRow,
  onRemoveRow,
  ...props
}: Props): ReactElement => {
  const [rows, setRows] = useState<readonly Result[]>(RESULTS);
  return (
    <EditableGrid<Result>
      label="Sınav sonuçları"
      columns={COLUMNS}
      rows={rows}
      rowKey={(row) => row.id}
      onChange={(changes: readonly GridChange<Result>[]) => {
        void onChange?.(changes);
        if (reject !== undefined) return Promise.reject(reject);
        setRows((all) =>
          all.map((row) => {
            const mine = changes.filter((change) => change.rowKey === row.id);
            return mine.reduce<Result>(
              (next, change) => ({ ...next, [change.columnKey]: change.value }),
              row
            );
          })
        );
        return undefined;
      }}
      onAddRow={
        onAddRow === undefined
          ? undefined
          : () => {
              onAddRow();
              setRows((all) => [
                ...all,
                {
                  id: `r${String(all.length + 1)}`,
                  name: "Yeni",
                  score: null,
                  note: "",
                },
              ]);
            }
      }
      onRemoveRow={
        onRemoveRow === undefined
          ? undefined
          : (row) => {
              void onRemoveRow(row);
              setRows((all) => all.filter((item) => item.id !== row.id));
            }
      }
      {...props}
    />
  );
};

const renderSheet = (props: Props = {}): ReturnType<typeof renderPattern> =>
  renderPattern(<Sheet {...props} />);

const cell = (row: number, col: number): HTMLElement =>
  document.querySelector(
    `[data-cell="${String(row)}:${String(col)}"]`
  ) as HTMLElement;
/** What a cell is refused with, as a screen reader is led to it. */
const problem = (row: number, col: number): string | null | undefined =>
  document.getElementById(
    cell(row, col).getAttribute("aria-describedby") ?? "none"
  )?.textContent;
const active = (): string | null =>
  document.querySelector("[data-active]")?.getAttribute("data-cell") ?? null;
const editor = (): HTMLInputElement | null =>
  document.querySelector<HTMLInputElement>(".hd-grid__editor");
const press = (key: string, init: Partial<KeyboardEventInit> = {}): boolean =>
  fireEvent.keyDown(document.activeElement as Element, { key, ...init });
/** Starts on a cell with the focus inside the grid. */
const focusCell = (row: number, col: number): void => {
  fireEvent.click(cell(row, col));
  cell(row, col).focus();
};
const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe("EditableGrid while the program is read-only", () => {
  const NOTICE = {
    message: "Lisans süreniz doldu.",
    tooltip: "Lisans süreniz doldu. Kayıt eklenemez, değiştirilemez.",
  };
  const renderLocked = (props: Props = {}): void => {
    renderPattern(
      <ReadOnlyProvider notice={NOTICE}>
        <Sheet onAddRow={vi.fn()} onRemoveRow={vi.fn()} {...props} />
      </ReadOnlyProvider>
    );
  };
  const typeIn = (): void => {
    focusCell(0, 1);
    press("5");
  };

  test("it is only read, and says why", async () => {
    const onChange = vi.fn();
    renderLocked({ onChange });
    typeIn();
    expect(editor()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    const grid = screen.getByRole("grid");
    expect(grid.getAttribute("aria-readonly")).toBe("true");
    const said = (grid.getAttribute("aria-describedby") as string)
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(said).toContain(NOTICE.tooltip);
    // Inside the frame: under it the line stood on the page's bare ground.
    expect(
      screen.getByText(NOTICE.tooltip).closest(".hd-grid__problem")
        ?.parentElement
    ).toBe(grid);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("one that writes nothing is typed in", () => {
    renderLocked({ isWrite: false });
    typeIn();
    expect(editor()?.value).toBe("5");
    expect(screen.queryByText(NOTICE.tooltip)).toBeNull();
  });

  test("one closed by itself does not blame the license", () => {
    renderLocked({ isReadOnly: true });
    typeIn();
    expect(editor()).toBeNull();
    expect(screen.queryByText(NOTICE.tooltip)).toBeNull();
  });
});

describe("EditableGrid under a page's Mod+Enter", () => {
  /** What the page would save: the cell as it stands when the shortcut runs. */
  const setup = (props: Props = {}) => {
    const saved: (string | null)[] = [];
    const Screen = (): ReactElement => {
      const onKeyDown = useShortcuts([
        {
          shortcut: "Mod+Enter",
          run: () => saved.push(cell(1, 1).textContent),
        },
      ]);
      return (
        <div onKeyDown={onKeyDown}>
          <Sheet {...props} />
        </div>
      );
    };
    renderPattern(<Screen />);
    focusCell(1, 1);
    return saved;
  };
  const type = (text: string): void => {
    press("7");
    fireEvent.change(editor() as HTMLInputElement, { target: { value: text } });
  };
  const wait = (): Promise<void> =>
    act(async () => {
      await new Promise((done) => setTimeout(done, 5));
    });

  test("should run it from a cell, which stays as it is", () => {
    const saved = setup();
    press("Enter", { ctrlKey: true });
    expect(saved).toEqual([""]);
    expect(editor()).toBeNull();
  });

  test("should save the open cell first, then run it once", async () => {
    const saved = setup();
    type("75");
    press("Enter", { ctrlKey: true });
    expect(saved).toEqual([]);
    await wait();
    expect(saved).toEqual(["75"]);
    expect(editor()).toBeNull();
    expect(active()).toBe("1:1");
    expect(document.activeElement).toBe(cell(1, 1));
  });

  test("should not run it when the cell or the program refuses the value", async () => {
    const saved = setup({ reject: new Error("Kaydedilemedi") });
    type("750");
    press("Enter", { ctrlKey: true });
    await wait();
    expect(editor()).not.toBeNull();
    fireEvent.change(editor() as HTMLInputElement, { target: { value: "75" } });
    press("Enter", { ctrlKey: true });
    await wait();
    expect(saved).toEqual([]);
    expect(screen.getByText(/Kaydedilemedi/)).toBeTruthy();
  });
});

describe("EditableGrid", () => {
  test("should draw a named grid with its heads, row headers and totals", async () => {
    renderSheet({ testId: "sheet" });
    const grid = screen.getByRole("grid", { name: "Sınav sonuçları" });
    expect(grid.getAttribute("aria-rowcount")).toBe("5");
    expect(grid.getAttribute("aria-colcount")).toBe("4");
    expect(grid.getAttribute("aria-readonly")).toBeNull();
    expect(
      screen.getAllByRole("columnheader").map((head) => head.textContent)
    ).toEqual(["Öğrenci", "Puan", "Not", "Sınıf"]);
    expect(
      screen.getAllByRole("rowheader").map((head) => head.textContent)
    ).toEqual(["Ayşe", "Mehmet", "Zeynep"]);
    expect(cell(0, 0).getAttribute("aria-readonly")).toBeNull();
    expect(cell(0, 1).getAttribute("aria-readonly")).toBeNull();
    expect(cell(2, 1).getAttribute("aria-readonly")).toBe("true");
    expect(cell(0, 3).getAttribute("aria-readonly")).toBe("true");
    expect(cell(0, 1).className).toBe("hd-grid__cell hd-grid__cell--end");
    expect(cell(0, 2).className).toBe("hd-grid__cell hd-grid__cell--center");
    expect(cell(0, 3).className).toBe("hd-grid__cell hd-grid__cell--start");
    expect(screen.getByText("Ort. 87,5").getAttribute("role")).toBe("gridcell");
    expect(cell(0, 0).tabIndex).toBe(0);
    expect(cell(0, 1).tabIndex).toBe(-1);
    // The cursor does not take the focus from the page.
    expect(document.activeElement).toBe(document.body);
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should count no totals row without totals", () => {
    renderSheet({
      columns: COLUMNS.map((column) => ({ ...column, total: undefined })),
    });
    expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe("4");
    expect(document.querySelector(".hd-grid__row--foot")).toBeNull();
  });

  test.each([
    ["ArrowDown", {}, [0, 1], "1:1"],
    ["ArrowUp", {}, [1, 1], "0:1"],
    ["ArrowRight", {}, [0, 1], "0:2"],
    ["ArrowLeft", {}, [0, 1], "0:0"],
    ["ArrowUp", {}, [0, 1], "0:1"],
    ["ArrowLeft", {}, [0, 0], "0:0"],
    ["ArrowRight", {}, [0, 3], "0:3"],
    ["ArrowDown", {}, [2, 1], "2:1"],
    ["Home", {}, [1, 2], "1:0"],
    ["Home", { ctrlKey: true }, [1, 2], "0:0"],
    ["End", {}, [1, 1], "1:3"],
    ["End", { metaKey: true }, [0, 1], "2:3"],
    ["Tab", {}, [0, 1], "0:2"],
    ["Tab", {}, [0, 3], "1:0"],
    ["Tab", { shiftKey: true }, [1, 2], "1:1"],
    ["Tab", { shiftKey: true }, [1, 0], "0:3"],
  ])(
    "should move with %s %o from %o to %s and take the focus there",
    (key, init, [row, col], to) => {
      renderSheet();
      focusCell(row as number, col as number);
      press(key, init);
      expect(active()).toBe(to);
      expect(document.activeElement?.getAttribute("data-cell")).toBe(to);
    }
  );

  test("should let Tab leave the grid at its ends", () => {
    renderSheet();
    focusCell(2, 3);
    expect(press("Tab")).toBe(true);
    expect(active()).toBe("2:3");
    focusCell(0, 0);
    expect(press("Tab", { shiftKey: true })).toBe(true);
    expect(active()).toBe("0:0");
  });

  test("should edit with a typed key and save with Enter, going down", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 1);
    press("7");
    const field = editor() as HTMLInputElement;
    expect(field.defaultValue).toBe("7");
    expect(field.getAttribute("aria-label")).toBe("Puan");
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: "75" } });
    expect(await violationsInBothThemes()).toEqual([]);
    press("Enter");
    await settle();
    expect(onChange).toHaveBeenCalledWith([
      { row: RESULTS[1], rowKey: "r2", columnKey: "score", value: 75 },
    ]);
    expect(editor()).toBeNull();
    expect(cell(1, 1).textContent).toBe("75");
    expect(active()).toBe("2:1");
    expect(document.activeElement).toBe(cell(2, 1));
  });

  test("should open the cell's text with Enter, F2 or a double click, selected", () => {
    renderSheet();
    focusCell(0, 1);
    press("Enter");
    const field = editor() as HTMLInputElement;
    expect(field.defaultValue).toBe("80");
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(2);
    press("Escape");
    expect(editor()).toBeNull();
    expect(document.activeElement).toBe(cell(0, 1));
    press("F2");
    expect(editor()?.defaultValue).toBe("80");
    press("Escape");
    fireEvent.doubleClick(cell(0, 1));
    expect(editor()?.defaultValue).toBe("80");
  });

  test("should not open a cell that cannot be edited", () => {
    renderSheet();
    for (const [row, col] of [
      [0, 0],
      [2, 1],
      [0, 3],
    ] as const) {
      focusCell(row, col);
      press("Enter");
      press("5");
      expect(editor()).toBeNull();
    }
  });

  test("should leave a key with Ctrl, Alt or a name to the program", () => {
    renderSheet();
    focusCell(0, 1);
    expect(press("c", { ctrlKey: true })).toBe(true);
    expect(press("c", { metaKey: true })).toBe(true);
    expect(press("c", { altKey: true })).toBe(true);
    expect(press("Shift")).toBe(true);
    expect(editor()).toBeNull();
  });

  test("should refuse what the cell refuses, keep the text and say why", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(0, 1);
    press("1");
    const field = editor() as HTMLInputElement;
    fireEvent.change(field, { target: { value: "120" } });
    press("Enter");
    expect(onChange).not.toHaveBeenCalled();
    expect(editor()).toBe(field);
    expect(field.value).toBe("120");
    expect(cell(0, 1).getAttribute("aria-invalid")).toBe("true");
    expect(cell(0, 1).getAttribute("data-invalid")).toBe("");
    const message = document.getElementById(
      cell(0, 1).getAttribute("aria-describedby") as string
    );
    expect(message?.textContent).toBe("Puan: 0 ile 100 arası");
    expect(await violationsInBothThemes()).toEqual([]);
    // Tab refuses it too and stays.
    press("Tab");
    expect(editor()).toBe(field);
    expect(active()).toBe("0:1");
    fireEvent.change(field, { target: { value: "12" } });
    press("Tab");
    await settle();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(active()).toBe("0:2");
    expect(cell(0, 1).getAttribute("aria-invalid")).toBeNull();
  });

  test("should drop the edit with Escape", () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(0, 2);
    press("x");
    press("Escape");
    expect(editor()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(cell(0, 2));
  });

  test("should let the editor keep its own typing keys", () => {
    renderSheet();
    focusCell(0, 2);
    press("x");
    const field = editor() as HTMLInputElement;
    expect(press("ArrowLeft")).toBe(true);
    expect(press("a")).toBe(true);
    expect(editor()).toBe(field);
    expect(active()).toBe("0:2");
  });

  test.each([
    ["Enter", { shiftKey: true }, [1, 2], "0:2"],
    ["Tab", {}, [1, 2], "1:3"],
    ["Tab", { shiftKey: true }, [1, 2], "1:1"],
    ["Tab", {}, [2, 3], "2:3"],
  ])(
    "should save with %s %o in the editor and move from %o to %s",
    async (key, init, [row, col], to) => {
      const onChange = vi.fn();
      renderSheet({
        onChange,
        columns: COLUMNS.map((column) =>
          column.key === "class"
            ? {
                ...column,
                edit: { text: () => "9-A", parse: (text) => ({ value: text }) },
              }
            : column
        ),
      });
      focusCell(row as number, col as number);
      press("z");
      press(key, init);
      await settle();
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(editor()).toBeNull();
      expect(active()).toBe(to);
      expect(document.activeElement).toBe(
        document.querySelector(`[data-cell="${to}"]`)
      );
    }
  );

  test("should go right after a save when told", async () => {
    renderSheet({ enterMoves: "right" });
    focusCell(0, 1);
    press("9");
    press("Enter");
    await settle();
    expect(active()).toBe("0:2");
  });

  test("should save what the editor holds when it loses the focus", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 2);
    press("a");
    const field = editor() as HTMLInputElement;
    fireEvent.change(field, { target: { value: "ara" } });
    fireEvent.blur(field);
    await settle();
    expect(onChange).toHaveBeenCalledWith([
      { row: RESULTS[1], rowKey: "r2", columnKey: "note", value: "ara" },
    ]);
    expect(editor()).toBeNull();
    expect(cell(1, 2).textContent).toBe("ara");
  });

  test("should save nothing more when the editor closed by a key loses the focus", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 2);
    press("a");
    const field = editor() as HTMLInputElement;
    press("Escape");
    // A browser may still blur the removed editor.
    fireEvent.blur(field);
    await settle();
    expect(onChange).not.toHaveBeenCalled();
  });

  test("should drop an edit when another cell is clicked and keep it on its own", () => {
    renderSheet();
    focusCell(0, 2);
    press("q");
    fireEvent.click(cell(0, 2));
    expect(editor()).not.toBeNull();
    fireEvent.click(cell(1, 2));
    expect(editor()).toBeNull();
    expect(active()).toBe("1:2");
  });

  test("should clear a cell with Delete or Backspace", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(0, 1);
    press("Delete");
    await settle();
    expect(onChange).toHaveBeenLastCalledWith([
      { row: RESULTS[0], rowKey: "r1", columnKey: "score", value: null },
    ]);
    expect(cell(0, 1).textContent).toBe("");
    focusCell(1, 2);
    press("Backspace");
    await settle();
    expect(cell(1, 2).textContent).toBe("");
    // A read-only cell keeps its value and the key.
    focusCell(0, 3);
    expect(press("Delete")).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test("should open the editor with the reason when a cell refuses to be emptied", () => {
    renderSheet({
      columns: COLUMNS.map((column) =>
        column.key === "score"
          ? {
              ...column,
              edit: {
                text: () => "",
                parse: (text: string) =>
                  text === "" ? { error: "Puan zorunlu" } : { value: text },
              },
            }
          : column
      ),
    });
    focusCell(0, 1);
    press("Delete");
    expect(editor()?.defaultValue).toBe("");
    expect(problem(0, 1)).toBe("Puan: Puan zorunlu");
  });

  test("should remove the active row with Ctrl+Backspace", () => {
    const onRemoveRow = vi.fn();
    renderSheet({ onRemoveRow });
    focusCell(1, 2);
    press("Backspace", { ctrlKey: true });
    expect(onRemoveRow).toHaveBeenCalledWith(RESULTS[1]);
    expect(screen.getAllByRole("rowheader")).toHaveLength(2);
  });

  test("should clear instead of removing without onRemoveRow", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 2);
    press("Backspace", { metaKey: true });
    await settle();
    expect(onChange).toHaveBeenCalledWith([
      { row: RESULTS[1], rowKey: "r2", columnKey: "note", value: "" },
    ]);
  });

  test("should add a row when Enter or the down arrow leaves the last one", async () => {
    const onAddRow = vi.fn();
    renderSheet({ onAddRow });
    focusCell(2, 2);
    press("ArrowDown");
    expect(onAddRow).toHaveBeenCalledTimes(1);
    expect(active()).toBe("3:2");
    expect(document.activeElement).toBe(cell(3, 2));
    press("y");
    press("Enter");
    await settle();
    expect(onAddRow).toHaveBeenCalledTimes(2);
    expect(active()).toBe("4:2");
    expect(cell(3, 2).textContent).toBe("y");
    // Tab from the very last cell goes on into a new row too.
    focusCell(4, 3);
    press("Tab");
    expect(onAddRow).toHaveBeenCalledTimes(3);
    expect(active()).toBe("5:0");
  });

  test("should keep the cursor on the last row while a new one has not come", () => {
    const onAddRow = vi.fn();
    renderPattern(
      <EditableGrid<Result>
        label="Satırlar"
        columns={COLUMNS}
        rows={RESULTS}
        rowKey={(row) => row.id}
        onChange={vi.fn()}
        onAddRow={onAddRow}
      />
    );
    focusCell(2, 1);
    press("ArrowDown");
    expect(onAddRow).toHaveBeenCalledTimes(1);
    expect(active()).toBe("2:1");
  });

  test("should show a rejected change's message on its cell until the next change", async () => {
    renderSheet({ reject: new Error("Sunucuya yazılamadı") });
    focusCell(0, 2);
    press("a");
    press("Enter");
    await settle();
    expect(problem(0, 2)).toBe("Not: Sunucuya yazılamadı");
    expect(cell(0, 2).getAttribute("aria-invalid")).toBe("true");
    // Editing again shows the message until the editor has its own.
    focusCell(0, 2);
    press("b");
    expect(problem(0, 2)).toBe("Not: Sunucuya yazılamadı");
  });

  test("should show a rejection that is not an Error as text", async () => {
    renderSheet({ reject: "kilitli" });
    focusCell(0, 2);
    press("Delete");
    await settle();
    expect(problem(0, 2)).toBe("Not: kilitli");
  });

  test("should show the program's own messages on cells", () => {
    renderSheet({ errors: { "r2:score": "Ortalama düştü" } });
    expect(problem(1, 1)).toBe("Puan: Ortalama düştü");
    expect(cell(1, 1).getAttribute("aria-invalid")).toBe("true");
  });

  test("should fill the cells from a pasted sheet and refuse what does not fit", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(0, 1);
    fireEvent.paste(cell(0, 1), {
      clipboardData: {
        getData: (type: string) =>
          type === "text/plain"
            ? "90\tiyi\tx\textra\r\nabc\tok\r\n70\r\n60\n"
            : "",
      },
    });
    await settle();
    expect(onChange).toHaveBeenCalledWith([
      { row: RESULTS[0], rowKey: "r1", columnKey: "score", value: 90 },
      { row: RESULTS[0], rowKey: "r1", columnKey: "note", value: "iyi" },
      { row: RESULTS[1], rowKey: "r2", columnKey: "note", value: "ok" },
    ]);
    expect(cell(0, 1).textContent).toBe("90");
    expect(cell(0, 2).textContent).toBe("iyi");
    expect(problem(1, 1)).toBe("Puan: 0 ile 100 arası");
    expect(cell(2, 1).textContent).toBe("95");
    expect(screen.getByRole("status").textContent).toBe("3 hücre yapıştırıldı");
  });

  const LINES = "1\ta\n2\tb\n3\tc\n4\td";
  const paste = (row: number, text: string): void => {
    fireEvent.paste(cell(row, 1), {
      clipboardData: { getData: () => text },
    });
  };

  test("should say how many pasted lines found no row", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 1);
    paste(1, LINES);
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      "Son 2 satır yapıştırılmadı: tabloda o kadar satır yok."
    );
    expect(await violationsInBothThemes()).toEqual([]);
    // The next edit has nothing left out.
    press("5");
    press("Enter");
    await settle();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("should ask for the rows a longer paste needs and fill them as they come", async () => {
    const onAddRows = vi.fn();
    const onChange = vi.fn();
    const added = (count: number): Result[] =>
      Array.from({ length: count }, (_, at) => ({
        id: `n${String(at)}`,
        name: "Yeni",
        score: null,
        note: "",
      }));
    const Sheet = (): ReactElement => {
      const [count, setCount] = useState(0);
      const [failure, setFailure] = useState<string | null>(null);
      return (
        <>
          <button onClick={() => setCount((all) => all + 1)}>gelsin</button>
          <button onClick={() => setFailure("olmadı")}>bozulsun</button>
          <EditableGrid<Result>
            label="Satırlar"
            columns={COLUMNS}
            rows={[...RESULTS, ...added(count)]}
            rowKey={(row) => row.id}
            onChange={onChange}
            onAddRows={(wanted) => {
              onAddRows(wanted);
              return failure === null
                ? undefined
                : Promise.reject(new Error(failure));
            }}
          />
        </>
      );
    };
    renderPattern(<Sheet />);
    focusCell(2, 1);
    paste(2, LINES);
    await settle();
    expect(onAddRows).toHaveBeenCalledWith(3);
    onChange.mockClear();
    const come = async (): Promise<void> => {
      fireEvent.click(screen.getByText("gelsin"));
      await settle();
    };
    await come();
    await come();
    await come();
    await come();
    const written = onChange.mock.calls.flatMap(
      ([changes]) => changes as GridChange<Result>[]
    );
    expect(
      written.map(({ rowKey, columnKey, value }) => [rowKey, columnKey, value])
    ).toEqual([
      ["n0", "score", 2],
      ["n0", "note", "b"],
      ["n1", "score", 3],
      ["n1", "note", "c"],
      ["n2", "score", 4],
      ["n2", "note", "d"],
    ]);
    expect(screen.queryByRole("alert")).toBeNull();
    // Rows that cannot be added are said, and nothing waits for later ones.
    fireEvent.click(screen.getByText("bozulsun"));
    focusCell(6, 1);
    paste(6, "5\n6");
    await settle();
    expect(screen.getByRole("alert").textContent).toMatch(/^Son 1 satır/);
    onChange.mockClear();
    await come();
    expect(onChange).not.toHaveBeenCalled();
  });

  test("should take the cell above on Ctrl+D", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 1);
    press("d", { ctrlKey: true });
    await settle();
    expect(cell(1, 1).textContent).toBe("80");
    // The first row has none above, a locked cell stays, and with Shift it is another key.
    for (const [row, col] of [
      [0, 1],
      [2, 1],
    ] as const) {
      focusCell(row, col);
      expect(press("D", { metaKey: true })).toBe(false);
    }
    focusCell(1, 2);
    expect(press("d", { ctrlKey: true, shiftKey: true })).toBe(true);
    await settle();
    expect(onChange).toHaveBeenCalledTimes(1);
    press("d");
    expect(cell(1, 2).querySelector("input")?.value).toBe("d");
  });

  test("should apply nothing from a paste it refuses whole and clear a refusal once the cell takes a value", async () => {
    const onChange = vi.fn();
    renderSheet({ onChange });
    focusCell(1, 1);
    fireEvent.paste(cell(1, 1), {
      clipboardData: { getData: () => "abc" },
    });
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(problem(1, 1)).toBe("Puan: 0 ile 100 arası");
    expect(screen.getByRole("status").textContent).toBe("0 hücre yapıştırıldı");
    press("5");
    press("Enter");
    await settle();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(cell(1, 1).textContent).toBe("5");
    expect(cell(1, 1).getAttribute("aria-invalid")).toBeNull();
  });

  test("should save once when the program moves the focus while a key closes the editor", async () => {
    const onChange = vi.fn();
    renderSheet({
      onChange,
      onAddRow: () => {
        (document.activeElement as HTMLElement).blur();
      },
    });
    focusCell(2, 2);
    press("s");
    press("Enter");
    await settle();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(cell(2, 2).textContent).toBe("s");
  });

  test("should paste nothing while editing, read only or empty", () => {
    const onChange = vi.fn();
    const paste = (text: string): boolean =>
      fireEvent.paste(document.activeElement as Element, {
        clipboardData: { getData: () => text },
      });
    const { unmount } = renderSheet({ onChange });
    focusCell(0, 1);
    expect(paste("")).toBe(true);
    press("5");
    expect(paste("7")).toBe(true);
    unmount();
    renderSheet({ onChange, isReadOnly: true });
    focusCell(0, 1);
    expect(paste("7")).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  test("should edit, clear and add nothing when read only", async () => {
    const onChange = vi.fn();
    const onAddRow = vi.fn();
    const onRemoveRow = vi.fn();
    renderSheet({ onChange, onAddRow, onRemoveRow, isReadOnly: true });
    expect(screen.getByRole("grid").getAttribute("aria-readonly")).toBe("true");
    expect(cell(0, 1).getAttribute("aria-readonly")).toBe("true");
    focusCell(2, 3);
    press("ArrowDown");
    expect(press("Tab")).toBe(true);
    press("Backspace", { ctrlKey: true });
    press("Delete");
    press("Enter");
    await settle();
    expect(onAddRow).not.toHaveBeenCalled();
    expect(onRemoveRow).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(editor()).toBeNull();
  });

  test("should keep the cursor on the last row when the rows get fewer", () => {
    const { rerender } = renderPattern(
      <EditableGrid<Result>
        label="Satırlar"
        columns={COLUMNS}
        rows={RESULTS}
        rowKey={(row) => row.id}
        onChange={vi.fn()}
      />
    );
    focusCell(2, 3);
    rerender(
      <EditableGrid<Result>
        label="Satırlar"
        columns={COLUMNS.slice(0, 2)}
        rows={RESULTS.slice(0, 1)}
        rowKey={(row) => row.id}
        onChange={vi.fn()}
      />
    );
    expect(active()).toBe("0:1");
  });

  test("should draw its loading, failed and empty states", async () => {
    const onRetry = vi.fn();
    const { rerender } = renderSheet({ isLoading: true });
    expect(screen.queryByRole("grid")).toBeNull();
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Sheet error="Sonuçlar okunamadı" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(
      <EditableGrid<Result>
        label="Satırlar"
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        onChange={vi.fn()}
        empty={{ title: "Öğrenci yok" }}
      />
    );
    expect(screen.getByText("Öğrenci yok").textContent).toBe("Öğrenci yok");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

describe("EditableGrid while its rows change", () => {
  const NEW: Result = { id: "r0", name: "Ali", score: null, note: "" };
  let setRows: (rows: readonly Result[]) => void = () => undefined;
  let setColumns: (columns: GridColumn<Result>[]) => void = () => undefined;
  const Live = ({
    onChange,
  }: {
    onChange: (changes: readonly GridChange<Result>[]) => void;
  }): ReactElement => {
    const [rows, writeRows] = useState<readonly Result[]>(RESULTS);
    const [columns, writeColumns] = useState(COLUMNS);
    setRows = writeRows;
    setColumns = writeColumns;
    return (
      <EditableGrid<Result>
        label="Satırlar"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        onChange={onChange}
      />
    );
  };

  test("should keep what is being typed on its own row when one comes in above", async () => {
    const onChange = vi.fn();
    renderPattern(<Live onChange={onChange} />);
    focusCell(1, 1);
    press("7");
    const field = editor() as HTMLInputElement;
    fireEvent.change(field, { target: { value: "75" } });
    act(() => setRows([NEW, ...RESULTS]));
    expect(editor()).toBe(field);
    expect(field.value).toBe("75");
    expect(cell(2, 1).contains(field)).toBe(true);
    press("Enter");
    await settle();
    expect(onChange.mock.calls).toEqual([
      [[{ row: RESULTS[1], rowKey: "r2", columnKey: "score", value: 75 }]],
    ]);
    expect(active()).toBe("3:1");
  });

  test("should keep it on its own column too", async () => {
    const onChange = vi.fn();
    renderPattern(<Live onChange={onChange} />);
    focusCell(1, 1);
    press("7");
    act(() => setColumns([COLUMNS[3], ...COLUMNS] as GridColumn<Result>[]));
    press("Enter");
    await settle();
    expect(onChange.mock.calls[0]?.[0]).toMatchObject([
      { rowKey: "r2", columnKey: "score", value: 7 },
    ]);
  });

  test("should write nothing into another row when the row of the open cell goes", async () => {
    const onChange = vi.fn();
    renderPattern(<Live onChange={onChange} />);
    focusCell(1, 1);
    press("7");
    act(() => setRows([RESULTS[0], RESULTS[2]] as Result[]));
    await settle();
    expect(editor()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(active()).toBe("1:1");
  });
});

describe("EditableGrid with a cell it could not read", () => {
  const unread = (): Element | null =>
    document.querySelector("[data-ui-unreadable]");
  /** Types a refused text and leaves for a button outside. */
  const leaveRefused = (): void => {
    focusCell(1, 1);
    press("7");
    const field = editor() as HTMLInputElement;
    fireEvent.change(field, { target: { value: "750" } });
    fireEvent.blur(field);
  };

  test("should keep the form around it from saving until it is right", async () => {
    const onFinish = vi.fn();
    renderPattern(
      <Wizard
        title="Notlar"
        steps={[{ id: "one", label: "Notlar", render: () => <Sheet /> }]}
        onFinish={onFinish}
      />
    );
    const save = (): void => {
      fireEvent.click(
        document.querySelector(
          ".hd-wizard__footer button:last-of-type"
        ) as HTMLElement
      );
    };
    leaveRefused();
    save();
    await settle();
    expect(onFinish).not.toHaveBeenCalled();
    expect(unread()).toBe(editor());
    fireEvent.change(editor() as HTMLInputElement, { target: { value: "75" } });
    fireEvent.blur(editor() as HTMLInputElement);
    await settle();
    save();
    await settle();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  test("should still say it once the cursor is elsewhere, and drop it with Escape", () => {
    renderSheet();
    leaveRefused();
    fireEvent.click(cell(0, 2));
    expect(editor()).toBeNull();
    expect(unread()).toBe(cell(1, 1));
    expect(problem(1, 1)).toContain("0 ile 100 arası");
    // The focus a refused save gives it brings the cursor along.
    act(() => cell(1, 1).focus());
    expect(active()).toBe("1:1");
    press("Enter");
    expect(unread()).toBe(editor());
    press("Escape");
    expect(unread()).toBeNull();
    expect(cell(1, 1).textContent).toBe("");
  });

  // Guard: "yarım" in a 64 px column broke its reason into five lines, and the digits typed next
  // were added to it ("5001,").
  test("should say why on a line of its own under the row, and let the next text replace it", () => {
    renderSheet();
    const rows = screen.getAllByRole("row").length;
    focusCell(1, 1);
    press("y");
    const field = editor() as HTMLInputElement;
    fireEvent.change(field, { target: { value: "yarım" } });
    press("Enter");
    expect(problem(1, 1)).toBe("Puan: 0 ile 100 arası");
    const line = document.querySelector(".hd-grid__problem");
    expect(line?.previousElementSibling).toBe(cell(1, 1).closest("[role=row]"));
    expect(cell(1, 1).closest("[role=row]")?.contains(line)).toBe(false);
    expect(screen.getAllByRole("row")).toHaveLength(rows);
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 5]);
    // The page's shortcut leaves it as ready.
    field.setSelectionRange(5, 5);
    press("Enter", { ctrlKey: true });
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 5]);
  });

  test("should put the next key after the first one, over a cell refused before too", () => {
    renderSheet();
    leaveRefused();
    fireEvent.click(cell(0, 2));
    focusCell(1, 1);
    press("2");
    const field = editor() as HTMLInputElement;
    expect(field.value).toBe("2");
    expect(field.selectionStart).toBe(field.selectionEnd);
  });

  test("should count a pasted text it refused, and not what the program refused", async () => {
    renderSheet({ reject: new Error("Kaydedilemedi") });
    focusCell(0, 1);
    fireEvent.paste(cell(0, 1), {
      clipboardData: { getData: () => "750\n60" },
    });
    await settle();
    expect(problem(1, 1)).toContain("Kaydedilemedi");
    expect(document.querySelectorAll("[data-ui-unreadable]")).toHaveLength(1);
    expect(unread()).toBe(cell(0, 1));
  });

  test("should hold back a document's writes, not its print", () => {
    const issue = vi.fn();
    const print = vi.fn();
    renderPattern(
      <DocumentEditor<Result>
        title="Fatura"
        columns={COLUMNS}
        lines={RESULTS}
        lineKey={(row) => row.id}
        onLinesChange={() => undefined}
        totals={[]}
        actions={[
          { id: "issue", label: "Faturayı kes", run: issue },
          { id: "print", label: "Yazdır", run: print, isWrite: false },
        ]}
      />
    );
    leaveRefused();
    fireEvent.click(screen.getByRole("button", { name: "Faturayı kes" }));
    expect(issue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yazdır" }));
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.change(editor() as HTMLInputElement, { target: { value: "75" } });
    fireEvent.blur(editor() as HTMLInputElement);
    fireEvent.click(screen.getByRole("button", { name: "Faturayı kes" }));
    expect(issue).toHaveBeenCalledTimes(1);
  });
});
