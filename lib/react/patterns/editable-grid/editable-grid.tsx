import { Spinner } from "@handijitcom/ui";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  ClipboardEvent,
  KeyboardEvent,
  ReactElement,
  ReactNode,
} from "react";

import { useAppKit } from "../../provider/app-kit-provider";
import { useReadOnly } from "../../read-only/read-only-provider";
import { useWorking } from "../../working/use-working";
import { PatternState } from "../pattern-state";
import type { EmptyContent } from "../pattern-state";

/** What typed or pasted text becomes: the cell's new value, or why it cannot be one. */
type CellParse = { value: unknown } | { error: string };

/** A column of the grid. */
type GridColumn<Row> = {
  key: string;
  label: string;
  /** CSS grid track: `140px`, `minmax(120px, 1fr)`. */
  width: string;
  align?: "start" | "end" | "center";
  /** The cell at rest. */
  render: (row: Row) => ReactNode;
  /** The row's name in this column (a person, a product): a row header, never edited. */
  isRowHeader?: boolean;
  /** How the cell is edited; without it the cell is read only. */
  edit?: {
    /** The text the editor starts with. */
    text: (row: Row) => string;
    /** Reads the typed text (`parseQuantity`, `parseKurus`, a list of choices). */
    parse: (text: string, row: Row) => CellParse;
    /** A row whose cell is not editable now (an approved line). */
    isDisabled?: (row: Row) => boolean;
  };
  /** The column's footer cell: a total that follows the rows ("canlı toplam"). */
  total?: ReactNode;
};

/** One edited cell. */
type GridChange<Row> = {
  row: Row;
  rowKey: string;
  columnKey: string;
  value: unknown;
};

type EditableGridProps<Row> = {
  /** The grid's accessible name ("Sınav sonuçları", "Haftalık uygunluk"). */
  label: string;
  columns: readonly GridColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /**
   * The edits, one or many (a paste). Controlled: a value stands once `rows` carry it. A
   * rejection's message is shown on the cell.
   */
  onChange: (changes: readonly GridChange<Row>[]) => void | Promise<void>;
  /** Messages the program keeps on cells (a rule across rows), by `${rowKey}:${columnKey}`. */
  errors?: Readonly<Record<string, string>>;
  /** Where Enter goes after a commit. Default `down` (the next row, as a results sheet wants). */
  enterMoves?: "down" | "right";
  /** Adds a row when Enter or ↓ leaves the last one (a document's lines). */
  onAddRow?: () => void;
  /**
   * 8.21: adds this many rows, for a paste longer than the rows below the active cell. The rest of
   * the paste is written once `rows` carry them. Without it the lines that did not fit are said
   * under the grid.
   */
  onAddRows?: (count: number) => void | Promise<void>;
  /**
   * Removes the active row on ⌘⌫ / Ctrl+Backspace. When it answers a promise (8.25.2) the row is at
   * work until then and is not removed twice; a rejection is said in a notice.
   */
  onRemoveRow?: (row: Row) => void | Promise<void>;
  /** A row drawn muted (a document's rejected line): still read and moved through. */
  isRowMuted?: (row: Row) => boolean;
  isReadOnly?: boolean;
  /**
   * 8.35: `false` for a grid that writes nothing (what to print, how many labels): it is typed in
   * while the program is read-only. Any other is only read then, and says why under it. Default true.
   */
  isWrite?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: EmptyContent;
  testId?: string;
};

type Cell = { row: number; col: number };
/** The cursor's cell: it stays on its row and column when others come in before them. */
type Anchor = Cell & { rowKey: string | null; columnKey: string | null };
/** The open cell, by its keys: a row that comes in above never takes what is being typed. */
type Editing = {
  rowKey: string;
  columnKey: string;
  text: string;
  /** Opened by a typed key: the next one follows it instead of replacing it. */
  isTyped: boolean;
};

const cellId = (key: string, column: string): string => `${key}:${column}`;

/** Where `key` stands now; the place it had (or the last one) once it is gone. */
const placeOf = (
  keys: readonly string[],
  key: string | null,
  index: number
): number => {
  const at = key === null ? -1 : keys.indexOf(key);
  return at === -1 ? Math.max(0, Math.min(index, keys.length - 1)) : at;
};

const without = (
  messages: Readonly<Record<string, string>>,
  keys: readonly string[]
): Readonly<Record<string, string>> =>
  Object.fromEntries(
    Object.entries(messages).filter(([key]) => !keys.includes(key))
  );

const CELL_CLASSES = {
  start: "hd-grid__cell hd-grid__cell--start",
  end: "hd-grid__cell hd-grid__cell--end",
  center: "hd-grid__cell hd-grid__cell--center",
} as const;

const cellClass = (align: keyof typeof CELL_CLASSES | undefined): string =>
  CELL_CLASSES[align ?? "start"];

/**
 * The `izgara` pattern and the inline editing of `liste-ayrinti`: a sheet a person fills from
 * the keyboard alone (15 exam results in a minute, a week of availability, a document's lines).
 * Arrows move; typing, Enter or F2 edits; Enter saves and goes down (or right), Tab right,
 * Shift+Enter up, Escape drops the edit; Delete clears; Ctrl+D takes the cell above (8.21); a
 * paste from a spreadsheet fills the cells from the active one on. A cell refuses what its `parse`
 * refuses, and says why; until it is typed again or dropped with Escape the form around it does not
 * save (`useUnreadableCheck` finds it). Not virtualised: a few hundred rows.
 */
const EditableGrid = <Row,>({
  label,
  columns,
  rows,
  rowKey,
  onChange,
  errors = {},
  enterMoves = "down",
  onAddRow,
  onAddRows,
  onRemoveRow,
  isRowMuted,
  isReadOnly: isClosed = false,
  isWrite = true,
  isLoading = false,
  error = null,
  onRetry,
  empty,
  testId,
}: EditableGridProps<Row>): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.grid;
  const { isWorking, start } = useWorking();
  const notice = useReadOnly();
  /** Why nothing can be typed that could be with a license in force. */
  const lock = isWrite && !isClosed ? notice : null;
  const isReadOnly = isClosed || lock !== null;
  const [active, setActive] = useState<Anchor>({
    row: 0,
    col: 0,
    rowKey: null,
    columnKey: null,
  });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [failures, setFailures] = useState<Readonly<Record<string, string>>>(
    {}
  );
  /** Cells whose text could not be read, typed or pasted: they still hold their old value. */
  const [refused, setRefused] = useState<Readonly<Record<string, string>>>({});
  const [announcement, setAnnouncement] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingAdd = useRef(false);
  /** The lines of a paste whose rows are not there yet, and the column they start in. */
  const waiting = useRef<{ lines: readonly string[]; col: number } | null>(
    null
  );
  /** What a paste left out, said until the next edit. */
  const [leftOut, setLeftOut] = useState<string | null>(null);
  /** The editor is closing by a key (Enter, Tab, Escape): its blur saves nothing more. */
  const closing = useRef(false);
  /** The editor closed by a key: the cursor's cell takes the focus back from the page. */
  const refocus = useRef(false);
  // The page's shortcut pressed in an open cell: handed on after the render that holds its value.
  const [passed, setPassed] = useState<{
    readonly cell: Element | null;
    readonly init: KeyboardEventInit;
  } | null>(null);
  useEffect(() => {
    if (passed === null) return;
    passed.cell?.dispatchEvent(
      new window.KeyboardEvent("keydown", passed.init)
    );
  }, [passed]);
  const base = useId();
  const hasTotals = columns.some((column) => column.total !== undefined);
  const template = useMemo(
    () => columns.map((column) => column.width).join(" "),
    [columns]
  );
  const rowCount = rows.length;
  const rowKeys = rows.map(rowKey);
  const columnKeys = columns.map((column) => column.key);
  const current: Cell = {
    row: placeOf(rowKeys, active.rowKey, active.row),
    col: placeOf(columnKeys, active.columnKey, active.col),
  };
  const isOpen =
    editing !== null &&
    editing.rowKey === rowKeys[current.row] &&
    editing.columnKey === columnKeys[current.col];
  const anchor = (row: number, col: number): void => {
    setActive({
      row,
      col,
      rowKey: rowKeys[row] as string,
      columnKey: columnKeys[col] as string,
    });
  };

  // The open cell's row is gone: what was typed belongs to no other row.
  if (editing !== null && !isOpen) setEditing(null);

  // A row added at the foot (Enter on the last line): the cursor goes into it.
  const previousCount = useRef(rowCount);
  useEffect(() => {
    if (pendingAdd.current && rowCount > previousCount.current) {
      pendingAdd.current = false;
      anchor(rowCount - 1, current.col);
    }
    previousCount.current = rowCount;
  });

  // The focus follows the cursor while the grid has it.
  useEffect(() => {
    const grid = gridRef.current;
    if (grid === null || editing !== null) return;
    if (!refocus.current && !grid.contains(document.activeElement)) return;
    refocus.current = false;
    grid
      .querySelector<HTMLElement>(
        `[data-cell="${String(current.row)}:${String(current.col)}"]`
      )
      ?.focus();
  }, [current.row, current.col, editing]);

  const editable = (rowIndex: number, colIndex: number): boolean => {
    const column = columns[colIndex] as GridColumn<Row>;
    const row = rows[rowIndex] as Row;
    return (
      !isReadOnly &&
      column.edit !== undefined &&
      column.isRowHeader !== true &&
      column.edit.isDisabled?.(row) !== true
    );
  };

  const move = (rowIndex: number, colIndex: number): void => {
    if (rowIndex >= rowCount && onAddRow !== undefined && !isReadOnly) {
      pendingAdd.current = true;
      onAddRow();
      anchor(rowCount - 1, colIndex);
      return;
    }
    anchor(
      Math.max(0, Math.min(rowIndex, rowCount - 1)),
      Math.max(0, Math.min(colIndex, columns.length - 1))
    );
  };

  const lastCol = columns.length - 1;
  /** Whether Tab (or Shift+Tab) leaves the grid from the active cell. */
  const tabLeaves = (forward: boolean): boolean =>
    forward
      ? current.row === rowCount - 1 &&
        current.col === lastCol &&
        (onAddRow === undefined || isReadOnly)
      : current.row === 0 && current.col === 0;

  /** Tab order: right, then the next row's first cell. */
  const step = (forward: boolean): void => {
    if (tabLeaves(forward)) return;
    if (forward)
      move(
        current.col === lastCol ? current.row + 1 : current.row,
        current.col === lastCol ? 0 : current.col + 1
      );
    else if (current.col > 0) move(current.row, current.col - 1);
    else move(current.row - 1, lastCol);
  };

  /** Hands the changes over; `after` runs once they are taken, and not when they are refused. */
  const apply = (changes: GridChange<Row>[], after?: () => void): void => {
    if (changes.length === 0) return;
    setLeftOut(null);
    const keys = changes.map((change) =>
      cellId(change.rowKey, change.columnKey)
    );
    setFailures((all) => without(all, keys));
    setRefused((all) => without(all, keys));
    void Promise.resolve()
      .then(() => onChange(changes))
      .then(() => after?.())
      .catch((cause: unknown) => {
        const message = cause instanceof Error ? cause.message : String(cause);
        setFailures((all) => ({
          ...all,
          ...Object.fromEntries(keys.map((key) => [key, message])),
        }));
      });
  };

  /** Opens the cursor's cell on this text. */
  const open = (text: string, isTyped = false): void => {
    anchor(current.row, current.col);
    setEditing({
      rowKey: rowKeys[current.row] as string,
      columnKey: columnKeys[current.col] as string,
      text,
      isTyped,
    });
  };

  /** Reads the editor's text into the cell; false when the cell refused it. */
  const commit = (text: string, after?: () => void): boolean => {
    const column = columns[current.col] as GridColumn<Row>;
    const row = rows[current.row] as Row;
    const parsed = (column.edit as NonNullable<GridColumn<Row>["edit"]>).parse(
      text,
      row
    );
    if ("error" in parsed) {
      // The editor stays (or opens) with the reason: its blur saves again.
      closing.current = false;
      open(text);
      setRefused((all) => ({
        ...all,
        [cellId(rowKey(row), column.key)]: parsed.error,
      }));
      return false;
    }
    setEditing(null);
    apply(
      [
        {
          row,
          rowKey: rowKey(row),
          columnKey: column.key,
          value: parsed.value,
        },
      ],
      after
    );
    return true;
  };

  const startEditing = (text?: string): void => {
    if (!editable(current.row, current.col)) return;
    const column = columns[current.col] as GridColumn<Row>;
    const row = rows[current.row] as Row;
    closing.current = false;
    open(
      text ?? (column.edit as NonNullable<GridColumn<Row>["edit"]>).text(row),
      text !== undefined
    );
  };

  /** The cursor goes to a cell that is pressed or takes the focus. */
  const enter = (rowIndex: number, colIndex: number): void => {
    if (rowIndex === current.row && colIndex === current.col) return;
    setEditing(null);
    anchor(rowIndex, colIndex);
  };

  const onEditorKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    event.stopPropagation();
    const text = event.currentTarget.value;
    if (event.key === "Escape") {
      event.preventDefault();
      closing.current = true;
      refocus.current = true;
      setEditing(null);
      setRefused((all) =>
        without(all, [
          cellId(
            rowKeys[current.row] as string,
            columnKeys[current.col] as string
          ),
        ])
      );
      return;
    }
    if (event.key !== "Enter" && event.key !== "Tab") return;
    event.preventDefault();
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      // The page's shortcut (Mod+Enter saves) waits for the cell: run at once, it would save the
      // page without what was just typed.
      const { ctrlKey, metaKey, shiftKey, altKey, code } = event;
      const cell = event.currentTarget.closest("[data-cell]");
      const pass = (): void => {
        setPassed({
          cell,
          init: {
            key: "Enter",
            code,
            ctrlKey,
            metaKey,
            shiftKey,
            altKey,
            bubbles: true,
            cancelable: true,
          },
        });
      };
      closing.current = true;
      refocus.current = true;
      if (!commit(text, pass)) {
        refocus.current = false;
        event.currentTarget.select();
      }
      return;
    }
    closing.current = true;
    refocus.current = true;
    if (!commit(text)) {
      refocus.current = false;
      // What is typed next takes the place of what could not be read.
      event.currentTarget.select();
      return;
    }
    if (event.key === "Tab") step(!event.shiftKey);
    else if (event.shiftKey) move(current.row - 1, current.col);
    else if (enterMoves === "right") step(true);
    else move(current.row + 1, current.col);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    // The editor keeps its own keys (it stops them), and an empty grid is not drawn.
    const mod = event.metaKey || event.ctrlKey;
    const handled = (): void => {
      event.preventDefault();
    };
    switch (event.key) {
      case "ArrowDown":
        handled();
        move(current.row + 1, current.col);
        return;
      case "ArrowUp":
        handled();
        move(current.row - 1, current.col);
        return;
      case "ArrowRight":
        handled();
        move(current.row, current.col + 1);
        return;
      case "ArrowLeft":
        handled();
        move(current.row, current.col - 1);
        return;
      case "Home":
        handled();
        move(mod ? 0 : current.row, 0);
        return;
      case "End":
        handled();
        move(mod ? rowCount - 1 : current.row, columns.length - 1);
        return;
      case "Tab":
        if (tabLeaves(!event.shiftKey)) return;
        handled();
        step(!event.shiftKey);
        return;
      case "Enter":
      case "F2":
        // Mod+Enter is the page's.
        if (mod) return;
        handled();
        startEditing();
        return;
      case "d":
      case "D":
        // Ctrl+D: the cell above, read as if it were typed here.
        if (mod && !event.shiftKey && !event.altKey) {
          handled();
          if (current.row > 0 && editable(current.row, current.col))
            commit(
              (
                (columns[current.col] as GridColumn<Row>).edit as NonNullable<
                  GridColumn<Row>["edit"]
                >
              ).text(rows[current.row - 1] as Row)
            );
          return;
        }
        break;
      case "Delete":
      case "Backspace":
        if (
          mod &&
          event.key === "Backspace" &&
          onRemoveRow !== undefined &&
          !isReadOnly
        ) {
          handled();
          const gone = rows[current.row] as Row;
          void start(rowKey(gone), () => onRemoveRow(gone));
          return;
        }
        if (!editable(current.row, current.col)) return;
        handled();
        commit("");
        return;
      default:
    }
    if ([...event.key].length === 1 && !mod && !event.altKey) {
      handled();
      startEditing(event.key);
    }
  };

  /** Writes pasted lines into the rows from `from` on; the lines without a row come back. */
  const fill = (
    lines: readonly string[],
    from: number,
    col: number
  ): readonly string[] => {
    const changes: GridChange<Row>[] = [];
    const unread: Record<string, string> = {};
    const fitting = lines.slice(0, Math.max(0, rowCount - from));
    fitting.forEach((line, lineIndex) => {
      const rowIndex = from + lineIndex;
      const row = rows[rowIndex] as Row;
      line.split("\t").forEach((piece, pieceIndex) => {
        const colIndex = col + pieceIndex;
        if (colIndex >= columns.length || !editable(rowIndex, colIndex)) return;
        const column = columns[colIndex] as GridColumn<Row>;
        const parsed = (
          column.edit as NonNullable<GridColumn<Row>["edit"]>
        ).parse(piece.trim(), row);
        if ("error" in parsed)
          unread[cellId(rowKey(row), column.key)] = parsed.error;
        else
          changes.push({
            row,
            rowKey: rowKey(row),
            columnKey: column.key,
            value: parsed.value,
          });
      });
    });
    apply(changes);
    setRefused((all) => ({ ...all, ...unread }));
    setAnnouncement(words.pasted(changes.length.toLocaleString(locale)));
    return lines.slice(fitting.length);
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>): void => {
    if (editing !== null || isReadOnly) return;
    const text = event.clipboardData.getData("text/plain");
    if (text === "") return;
    event.preventDefault();
    setLeftOut(null);
    const left = fill(
      text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n"),
      current.row,
      current.col
    );
    waiting.current = null;
    if (left.length === 0) return;
    const sayLeft = (): void => {
      waiting.current = null;
      setLeftOut(words.notPasted(left.length.toLocaleString(locale)));
    };
    if (onAddRows === undefined) {
      sayLeft();
      return;
    }
    waiting.current = { lines: left, col: current.col };
    void Promise.resolve()
      .then(() => onAddRows(left.length))
      .catch(sayLeft);
  };

  // The rows a paste asked for have come, all of them or some: its next lines go into them.
  const filledCount = useRef(rowCount);
  useEffect(() => {
    const from = filledCount.current;
    filledCount.current = rowCount;
    if (waiting.current === null || rowCount <= from) return;
    const { lines, col } = waiting.current;
    const left = fill(lines, from, col);
    waiting.current = left.length === 0 ? null : { lines: left, col };
  });

  return (
    <PatternState
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEmpty={rowCount === 0}
      empty={empty}
    >
      <div className="hd-grid" data-testid={testId}>
        <p id={`${base}-help`} className="hd-visually-hidden">
          {words.instructions}
        </p>
        <div
          ref={gridRef}
          className="hd-grid__table"
          role="grid"
          // One set of tracks for every row (each row a subgrid): a long cell widens its whole
          // column, never its own row alone.
          style={{ gridTemplateColumns: template }}
          aria-label={label}
          aria-rowcount={rowCount + (hasTotals ? 2 : 1)}
          aria-colcount={columns.length}
          aria-readonly={isReadOnly || undefined}
          aria-describedby={
            lock === null ? `${base}-help` : `${base}-help ${base}-lock`
          }
          onKeyDown={onKeyDown}
          onPaste={onPaste}
        >
          <div
            className="hd-grid__row hd-grid__row--head"
            role="row"
            aria-rowindex={1}
          >
            {columns.map((column) => (
              <span
                key={column.key}
                role="columnheader"
                className={cellClass(column.align)}
              >
                {column.label}
              </span>
            ))}
          </div>
          {rows.map((row, rowIndex) => {
            const key = rowKey(row);
            const isLeaving = isWorking(key);
            const errorIdOf = (colIndex: number): string =>
              `${base}-${String(rowIndex)}-${String(colIndex)}`;
            const errorOf = ({ key: column }: GridColumn<Row>) => {
              const id = cellId(key, column);
              return refused[id] ?? failures[id] ?? errors[id];
            };
            return (
              <Fragment key={key}>
                <div
                  className="hd-grid__row"
                  role="row"
                  data-muted={
                    isLeaving || isRowMuted?.(row) === true || undefined
                  }
                  aria-busy={isLeaving || undefined}
                  aria-rowindex={rowIndex + 2}
                >
                  {columns.map((column, colIndex) => {
                    const id = cellId(key, column.key);
                    const isActive =
                      rowIndex === current.row && colIndex === current.col;
                    const isUnread = refused[id] !== undefined;
                    const isEditing = isActive && isOpen;
                    const canEdit = editable(rowIndex, colIndex);
                    const shownError = errorOf(column);
                    return (
                      <div
                        key={column.key}
                        role={
                          column.isRowHeader === true ? "rowheader" : "gridcell"
                        }
                        data-cell={`${String(rowIndex)}:${String(colIndex)}`}
                        data-active={isActive || undefined}
                        data-invalid={shownError === undefined ? undefined : ""}
                        // ui's forms look for it before they save, and take the focus to it.
                        data-ui-unreadable={
                          isUnread && !isEditing ? "" : undefined
                        }
                        aria-readonly={
                          column.isRowHeader === true
                            ? undefined
                            : !canEdit || undefined
                        }
                        aria-invalid={
                          shownError === undefined ? undefined : true
                        }
                        aria-describedby={
                          shownError === undefined
                            ? undefined
                            : errorIdOf(colIndex)
                        }
                        tabIndex={isActive ? 0 : -1}
                        className={cellClass(column.align)}
                        onClick={() => {
                          enter(rowIndex, colIndex);
                        }}
                        onFocus={() => {
                          enter(rowIndex, colIndex);
                        }}
                        onDoubleClick={() => {
                          startEditing();
                        }}
                      >
                        {isEditing ? (
                          <input
                            className="hd-grid__editor"
                            aria-label={`${column.label}`}
                            data-ui-unreadable={isUnread ? "" : undefined}
                            defaultValue={editing.text}
                            // The editor opens with the first typed key or the cell's text.
                            autoFocus
                            onFocus={(event) => {
                              if (!editing.isTyped)
                                event.currentTarget.select();
                            }}
                            onKeyDown={onEditorKeyDown}
                            onBlur={(event) => {
                              if (closing.current) closing.current = false;
                              else commit(event.currentTarget.value);
                            }}
                          />
                        ) : (
                          column.render(row)
                        )}
                        {isLeaving && colIndex === 0 && (
                          <Spinner size="sm" label="" />
                        )}
                      </div>
                    );
                  })}
                </div>
                {/* Under the row, as wide as the grid: in a narrow cell it broke into five lines. */}
                {columns.map((column, colIndex) => {
                  const message = errorOf(column);
                  return message === undefined ? null : (
                    <span
                      key={column.key}
                      id={errorIdOf(colIndex)}
                      className="hd-grid__problem"
                    >
                      <span className="hd-grid__error">
                        {words.invalid(column.label, message)}
                      </span>
                    </span>
                  );
                })}
              </Fragment>
            );
          })}
          {hasTotals && (
            <div
              className="hd-grid__row hd-grid__row--foot"
              role="row"
              aria-rowindex={rowCount + 2}
            >
              {columns.map((column) => (
                <span
                  key={column.key}
                  role="gridcell"
                  className={cellClass(column.align)}
                >
                  {column.total}
                </span>
              ))}
            </div>
          )}
          {/* In the frame: under it the line stood on the page's ground, or on its card's edge. */}
          {lock !== null && (
            <span className="hd-grid__problem">
              <span id={`${base}-lock`} className="hd-grid__lock">
                {lock.tooltip}
              </span>
            </span>
          )}
        </div>
        {leftOut !== null && (
          <p className="hd-grid__error" role="alert">
            {leftOut}
          </p>
        )}
        <p className="hd-visually-hidden" role="status">
          {announcement}
        </p>
      </div>
    </PatternState>
  );
};

export type { CellParse, EditableGridProps, GridChange, GridColumn };
export { EditableGrid };
