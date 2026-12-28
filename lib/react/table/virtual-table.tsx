import { totalText, trackMinWidth, widenTrack } from "@handijitcom/app-kit";
import {
  Button,
  EmptyState,
  Skeleton,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  ReactElement,
  ReactNode,
  UIEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ExclamationTriangle,
} from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";
import { edgesOf, nextEdges, NO_EDGES } from "./scroll-edges";
import type { Edges } from "./scroll-edges";

/** A column of the table. */
type Column<Row> = {
  /** Unique among the columns. */
  key: string;
  /** The header text. */
  label: string;
  /**
   * CSS grid track: `120px`, `minmax(160px, 2fr)`, `minmax(8rem, 1fr)`, `1fr`. Its minimum rises
   * to what the header and the drawn cells need (up to 320px), so content is cut only past that.
   */
  width: string;
  /** Alignment of the header and the cells (`end` for numbers). */
  align?: "start" | "end" | "center";
  /** The sort key sent to the data layer; omitted for an unsortable column. */
  sortKey?: string;
  /** The cell of a row. */
  render: (row: Row) => ReactNode;
  /** The header's tooltip. */
  hint?: string;
  /** 8.33: an amount: end-aligned and drawn to stand out from the words beside it. */
  isMoney?: boolean;
  /** @deprecated No effect: every column is drawn, and a table wider than its box scrolls sideways. */
  drop?: number;
};

/** The sort of a table. */
type Sort = {
  /** A column's `sortKey`. */
  key: string;
  /** Ascending or descending. */
  direction: "asc" | "desc";
};

/** The key of a row: what its selection holds. */
type RowKey = string | number;

type VirtualTableProps<Row> = {
  /** The accessible name of the grid. */
  label: string;
  /** The columns, in order. */
  columns: readonly Column<Row>[];
  /** The rows loaded so far. */
  rows: readonly Row[];
  /** The key of a row. */
  rowKey: (row: Row) => RowKey;
  /** Every row there is, when known (paged data). */
  total?: number;
  /** 8.5: there are more than `total` (a count that stopped): the footer says "10.000+". */
  isTotalCapped?: boolean;
  /** More rows follow what is loaded (paged data). Given, it decides `onEndReached` instead of `total`. */
  hasMore?: boolean;
  /** The first rows are loading. */
  isLoading?: boolean;
  /** Why the rows could not be loaded. */
  error?: string | null;
  /** "Try again" after a failed load (default the provider's `reloadAll`; none without either). */
  onRetry?: () => void;
  /** The empty state. */
  empty?: { title: string; description?: string; action?: ReactNode };
  /** The current sort. */
  sort?: Sort;
  /** Called with the next sort when a sortable header is clicked. */
  onSort?: (sort: Sort) => void;
  /** Enter or a double click on a row. */
  onOpen?: (row: Row) => void;
  /** The row under the cursor changed (arrows, a click): a detail pane that follows it. */
  onActiveChange?: (row: Row) => void;
  /** Puts the cursor on this row when it is among the rows (a record opened from elsewhere). */
  activeKey?: RowKey | null;
  /** Called when the loaded rows near their end, or do not fill the view, while more exist. */
  onEndReached?: () => void;
  /** The selected rows' keys; with `onSelectionChange` the table draws checkboxes. */
  selection?: ReadonlySet<RowKey>;
  /** Called with the next selection. */
  onSelectionChange?: (next: Set<RowKey>) => void;
  /** A row's tone: a coloured edge or muted text. */
  rowTone?: (row: Row) => "warning" | "danger" | "muted" | null;
  /** The height of a row and the header in px (default 38). */
  rowHeight?: number;
  /** Shown in the footer next to the count ("Toplam değer: …"). */
  footer?: ReactNode;
  /** `data-testid` of the table. */
  testId?: string;
};

const OVERSCAN = 8;
/** How close to the end, in rows, the next page is asked for. */
const END_THRESHOLD = 20;
const SELECT_COLUMN = 36;
/** The widest a column grows for its content; longer text ends in an ellipsis. */
const MAX_CONTENT = 320;
/** The sort arrow beside a sortable header and its gap (`.hd-table__sort`). */
const SORT_ARROW = 15;

/** The widths the content of these rows and columns needs, by column key. */
type Measured<Row> = {
  rows: readonly Row[];
  columns: readonly Column<Row>[];
  widths: ReadonlyMap<string, number>;
};

const NOTHING_MEASURED: ReadonlyMap<string, number> = new Map();

const pxOf = (value: string): number => {
  const px = Number.parseFloat(value);
  return Number.isFinite(px) ? px : 0;
};

/**
 * The width each drawn column needs, in px: its header label or its widest drawn cell, the
 * cell's padding and a sortable header's arrow included, at most `MAX_CONTENT`. A column whose
 * content is not laid out (scroll width 0) is left out.
 */
const measureColumns = (grid: HTMLElement): Map<string, number> => {
  const needed = new Map<string, number>();
  // Every cell has the same padding: one cell's is read.
  const cell = grid.querySelector<HTMLElement>(".hd-table__cell");
  if (cell === null) return needed;
  const style = getComputedStyle(cell);
  const padding = pxOf(style.paddingLeft) + pxOf(style.paddingRight);
  for (const content of grid.querySelectorAll<HTMLElement>("[data-column]")) {
    // `scrollWidth` is rounded: 1px more keeps a fractional text clear of the ellipsis.
    const natural = content.scrollWidth;
    if (natural === 0) continue;
    const key = content.dataset.column as string;
    const arrow = content.dataset.sortable === undefined ? 0 : SORT_ARROW;
    const width = Math.min(MAX_CONTENT, natural + 1 + padding + arrow);
    if (width > (needed.get(key) ?? 0)) needed.set(key, width);
  }
  return needed;
};

/** `isStuck`: the column stays in place while the others scroll sideways. */
const cellClass = (
  { align, isMoney = false }: Pick<Column<never>, "align" | "isMoney">,
  isStuck: boolean
): string =>
  [
    `hd-table__cell hd-table__cell--${align ?? (isMoney ? "end" : "start")}`,
    ...(isMoney ? ["hd-table__cell--money"] : []),
    ...(isStuck ? ["hd-table__cell--stuck"] : []),
  ].join(" ");

const nextSort = (column: Column<unknown>, sort: Sort | undefined): Sort => {
  const sorted = sort !== undefined && column.sortKey === sort.key;
  let direction: Sort["direction"];
  if (sorted) direction = sort.direction === "asc" ? "desc" : "asc";
  else direction = column.align === "end" ? "desc" : "asc";
  return { key: column.sortKey as string, direction };
};

/**
 * A program's list: virtualised (only the visible rows exist), keyboard-first (↑ ↓ Home End
 * PageUp PageDown move, Enter opens, Space selects, ⌘A selects all, Escape clears), with
 * sorting, selection and the four states a list has (loading, failed, empty, rows). Columns that do
 * not fit scroll sideways while the first one stays, and an arrow on the header leads to them. Paged data asks for its next page through `onEndReached`.
 */
const VirtualTable = <Row,>({
  label,
  columns,
  rows,
  rowKey,
  total,
  isTotalCapped = false,
  hasMore,
  isLoading = false,
  error = null,
  onRetry,
  empty,
  sort,
  onSort,
  onOpen,
  onActiveChange,
  activeKey: wantedKey = null,
  onEndReached,
  selection,
  onSelectionChange,
  rowTone,
  rowHeight = 38,
  footer,
  testId,
}: VirtualTableProps<Row>): ReactElement => {
  const { labels, locale, reloadAll } = useAppKit();
  const retry = onRetry ?? reloadAll;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(480);
  const [tableWidth, setTableWidth] = useState(0);
  const [rootFontSize, setRootFontSize] = useState(16);
  // What each column's content needs, grown as wider content is drawn: never shrunk while the
  // rows and the columns stay (a column keeps its width while rows scroll by, and one that gave
  // way comes back as wide), measured afresh for new ones (a reference's id gives way to its name).
  const [measured, setMeasured] = useState<Measured<Row>>(() => ({
    rows,
    columns,
    widths: new Map(),
  }));
  const needed =
    measured.rows === rows && measured.columns === columns
      ? measured.widths
      : NOTHING_MEASURED;
  const [edges, setEdges] = useState<Edges>(NO_EDGES);
  const wantedIndex =
    wantedKey === null
      ? -1
      : rows.findIndex((row) => rowKey(row) === wantedKey);
  const [activeIndex, setActive] = useState(Math.max(0, wantedIndex));
  // A new wanted row (or the rows that bring it) moves the cursor, before any effect tells.
  const [placed, setPlaced] = useState({ key: wantedKey, index: wantedIndex });
  if (placed.key !== wantedKey || placed.index !== wantedIndex) {
    setPlaced({ key: wantedKey, index: wantedIndex });
    if (wantedIndex >= 0) setActive(wantedIndex);
  }
  // A shorter list (a new filter) keeps the cursor on its last row.
  const active = Math.max(0, Math.min(activeIndex, rows.length - 1));
  const selectable = selection !== undefined && onSelectionChange !== undefined;
  const reserved = selectable ? SELECT_COLUMN : 0;
  // Each column at least as wide as its content needs.
  const shown = useMemo(
    () =>
      columns.map((column) => ({
        column,
        width: widenTrack(
          column.width,
          needed.get(column.key) ?? 0,
          rootFontSize
        ),
      })),
    [columns, needed, rootFontSize]
  );
  const template = useMemo(
    () =>
      [
        ...(selectable ? [`${String(SELECT_COLUMN)}px`] : []),
        ...shown.map((entry) => entry.width),
      ].join(" "),
    [shown, selectable]
  );
  // Columns that do not fit scroll sideways: the header and the rows are as wide as the
  // narrowest widths of the columns, so their lines and the cursor run under every column.
  const contentWidth = shown.reduce(
    (sum, entry) => sum + trackMinWidth(entry.width, rootFontSize),
    reserved
  );
  // The first column stays with the checkbox before it, unless they would take over half of the box.
  const lead = reserved + trackMinWidth(shown[0]?.width ?? "", rootFontSize);
  const isStuck =
    tableWidth > 0 && contentWidth > tableWidth && lead <= tableWidth / 2;
  const moreExist =
    hasMore ?? (total !== undefined && (isTotalCapped || rows.length < total));

  // The row under the cursor, told once per row (not per render).
  const activeRow = rows[active];
  const activeKey = activeRow === undefined ? null : rowKey(activeRow);
  const activeChange = useRef(onActiveChange);
  useEffect(() => {
    activeChange.current = onActiveChange;
  });
  useEffect(() => {
    if (activeRow !== undefined) activeChange.current?.(activeRow);
    // Only a change of row tells: a new array with the same row under the cursor does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  useLayoutEffect(() => {
    const element = scrollRef.current as HTMLDivElement;
    const measure = (): void => {
      setRootFontSize(
        pxOf(getComputedStyle(document.documentElement).fontSize) || 16
      );
      setViewport(element.clientHeight);
      setTableWidth(element.clientWidth);
    };
    measure();
    // Electron has it; a test page or an old engine without it keeps the first measure.
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Rows that do not fill the view never scroll, so no scroll would ever ask for the next page.
  // Asked once per number of rows: a new callback, a resize or a failed page asks nothing more.
  const endReached = useRef(onEndReached);
  const askedAt = useRef(-1);
  useEffect(() => {
    endReached.current = onEndReached;
  });
  useEffect(() => {
    if (
      moreExist &&
      !isLoading &&
      rows.length > 0 &&
      askedAt.current !== rows.length &&
      (rows.length + 1) * rowHeight <= viewport
    ) {
      askedAt.current = rows.length;
      endReached.current?.();
    }
  }, [moreExist, isLoading, rows.length, rowHeight, viewport]);

  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
  const end = Math.min(
    rows.length,
    Math.ceil((scrollTop + viewport) / rowHeight) + OVERSCAN
  );

  // After a draw that can change them: the content's widths (a state only when one grows) and the scrolled edges.
  useLayoutEffect(() => {
    const element = scrollRef.current as HTMLDivElement;
    const drawn = measureColumns(element);
    setMeasured((previous) => {
      const isSame = previous.rows === rows && previous.columns === columns;
      const widths = new Map(isSame ? previous.widths : undefined);
      let grew = !isSame;
      for (const [key, width] of drawn) {
        if (width > (widths.get(key) ?? 0)) {
          widths.set(key, width);
          grew = true;
        }
      }
      return grew ? { rows, columns, widths } : previous;
    });
    const now = edgesOf(element);
    setEdges((previous) => nextEdges(previous, now));
  }, [rows, columns, start, end, shown, sort, contentWidth, tableWidth]);

  const onScroll = (event: UIEvent<HTMLDivElement>): void => {
    const element = event.currentTarget;
    setScrollTop(element.scrollTop);
    const now = edgesOf(element);
    setEdges((previous) => nextEdges(previous, now));
    if (
      onEndReached !== undefined &&
      moreExist &&
      element.scrollTop + element.clientHeight >
        element.scrollHeight - rowHeight * END_THRESHOLD
    ) {
      onEndReached();
    }
  };

  // Most of a page on: what stood at the edge is still in sight.
  const scrollSideways = (direction: 1 | -1): void => {
    const element = scrollRef.current as HTMLDivElement;
    element.scrollLeft += direction * (tableWidth - (isStuck ? lead : 0)) * 0.8;
  };

  // The header is sticky and one row high: a row is visible below it, not under it.
  const scrollIntoView = useCallback(
    (index: number) => {
      const element = scrollRef.current as HTMLDivElement;
      const top = index * rowHeight;
      if (top < element.scrollTop) element.scrollTop = top;
      else if (top + rowHeight * 2 > element.scrollTop + element.clientHeight)
        element.scrollTop = top + rowHeight * 2 - element.clientHeight;
    },
    [rowHeight]
  );

  const toggle = (
    current: ReadonlySet<RowKey>,
    change: (next: Set<RowKey>) => void,
    key: RowKey
  ): void => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    change(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (rows.length === 0) return;
    const page = Math.max(1, Math.floor(viewport / rowHeight) - 1);
    const move = (index: number): void => {
      const next = Math.max(0, Math.min(rows.length - 1, index));
      setActive(next);
      scrollIntoView(next);
      event.preventDefault();
    };
    const row = rows[active] as Row;
    switch (event.key) {
      case "ArrowDown":
        move(active + 1);
        break;
      case "ArrowUp":
        move(active - 1);
        break;
      case "PageDown":
        move(active + page);
        break;
      case "PageUp":
        move(active - page);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(rows.length - 1);
        break;
      case "Enter":
        onOpen?.(row);
        event.preventDefault();
        break;
      case " ":
        if (selectable) {
          toggle(selection, onSelectionChange, rowKey(row));
          event.preventDefault();
        }
        break;
      case "a":
      case "A":
        if ((event.metaKey || event.ctrlKey) && selectable) {
          onSelectionChange(new Set(rows.map(rowKey)));
          event.preventDefault();
        }
        break;
      case "Escape":
        if (selectable && selection.size > 0) {
          onSelectionChange(new Set());
          event.preventDefault();
        }
        break;
      default:
    }
  };

  const allSelected =
    selectable &&
    rows.length > 0 &&
    rows.every((row) => selection.has(rowKey(row)));
  const header = (
    <div
      className="hd-table__header"
      style={{
        gridTemplateColumns: template,
        height: rowHeight,
        minWidth: contentWidth,
      }}
      role="row"
    >
      {selectable && (
        <span className={cellClass({}, isStuck)} role="columnheader">
          <input
            type="checkbox"
            className="hd-table__check"
            aria-label={labels.table.selectAll}
            checked={allSelected}
            onChange={() =>
              onSelectionChange(
                allSelected ? new Set() : new Set(rows.map(rowKey))
              )
            }
          />
        </span>
      )}
      {shown.map(({ column }, position) => {
        const sorted = sort !== undefined && column.sortKey === sort.key;
        const sortable = column.sortKey !== undefined && onSort !== undefined;
        const content = (
          <>
            <span
              className="hd-table__label"
              data-column={column.key}
              data-sortable={sortable || undefined}
            >
              {column.label}
            </span>
            {sorted &&
              (sort.direction === "asc" ? (
                <ArrowUp aria-hidden="true" />
              ) : (
                <ArrowDown aria-hidden="true" />
              ))}
          </>
        );
        return (
          <span
            key={column.key}
            role="columnheader"
            title={column.hint}
            aria-sort={
              sorted
                ? sort.direction === "asc"
                  ? "ascending"
                  : "descending"
                : undefined
            }
            className={cellClass(column, isStuck && position === 0)}
            style={position === 0 ? { left: reserved } : undefined}
          >
            {sortable ? (
              <button
                type="button"
                className="hd-table__sort"
                onClick={() =>
                  onSort(nextSort(column as Column<unknown>, sort))
                }
              >
                {content}
              </button>
            ) : (
              content
            )}
          </span>
        );
      })}
    </div>
  );

  // A state in place of the rows, inside a row and a cell of its own: a grid holds rows only
  // (axe `aria-required-children`).
  const stateRow = (content: ReactNode): ReactNode => (
    <div role="row">
      <div role="gridcell" aria-colspan={shown.length + (selectable ? 1 : 0)}>
        {content}
      </div>
    </div>
  );

  let body: ReactNode;
  if (error !== null && rows.length === 0) {
    const detail =
      error !== "" &&
      error !== labels.table.failed &&
      error !== labels.errors.unexpected
        ? error
        : null;
    body = stateRow(
      <div className="hd-table__state" role="alert">
        <ExclamationTriangle aria-hidden="true" />
        <span>
          {labels.table.failed}
          {detail !== null && <> {detail}</>}
        </span>
        {retry !== undefined && (
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={retry}
          >
            {labels.table.retry}
          </Button>
        )}
      </div>
    );
  } else if (isLoading && rows.length === 0) {
    body = stateRow(
      <div className="hd-table__skeleton" aria-busy="true">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} height={14} />
        ))}
      </div>
    );
  } else if (rows.length === 0) {
    body = stateRow(
      <div className="hd-table__state">
        <EmptyState
          title={empty?.title ?? labels.table.empty}
          description={empty?.description}
          action={empty?.action}
        />
      </div>
    );
  } else {
    body = (
      <div
        role="rowgroup"
        style={{
          height: rows.length * rowHeight,
          minWidth: contentWidth,
          position: "relative",
        }}
      >
        {rows.slice(start, end).map((row, offset) => {
          const index = start + offset;
          const key = rowKey(row);
          const tone = rowTone?.(row) ?? null;
          const isSelected = selectable && selection.has(key);
          return (
            <div
              key={key}
              role="row"
              aria-rowindex={index + 2}
              aria-selected={selectable ? isSelected : undefined}
              data-active={index === active || undefined}
              className={[
                "hd-table__row",
                tone === null ? "" : `hd-table__row--${tone}`,
                isSelected ? "hd-table__row--selected" : "",
              ]
                .filter((name) => name !== "")
                .join(" ")}
              style={{
                gridTemplateColumns: template,
                height: rowHeight,
                transform: `translateY(${String(index * rowHeight)}px)`,
              }}
              onClick={() => setActive(index)}
              onDoubleClick={() => onOpen?.(row)}
            >
              {selectable && (
                <span className={cellClass({}, isStuck)} role="gridcell">
                  <input
                    type="checkbox"
                    tabIndex={-1}
                    className="hd-table__check"
                    aria-label={labels.table.selectRow}
                    checked={isSelected}
                    onChange={() => toggle(selection, onSelectionChange, key)}
                    onClick={(event) => event.stopPropagation()}
                  />
                </span>
              )}
              {shown.map(({ column }, position) => (
                <span
                  key={column.key}
                  role="gridcell"
                  className={cellClass(column, isStuck && position === 0)}
                  style={position === 0 ? { left: reserved } : undefined}
                >
                  <span
                    className="hd-table__content"
                    data-column={column.key}
                    data-qa-kind={column.isMoney === true ? "money" : undefined}
                  >
                    {column.render(row)}
                  </span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  const count = (value: number): string => value.toLocaleString(locale);
  const isOpenEnded = total === undefined && hasMore === true;
  // The rows may have gone past where the count stopped.
  const isPast = isTotalCapped && rows.length >= (total as number);
  return (
    <div className="hd-table" data-testid={testId}>
      {/* The frame holds the grid and the two edge shadows that tell columns are scrolled away. */}
      <div
        className={[
          "hd-table__frame",
          edges.start ? "hd-table__frame--start" : "",
          edges.end ? "hd-table__frame--end" : "",
        ]
          .filter((name) => name !== "")
          .join(" ")}
        style={
          {
            "--table-lead": `${String(isStuck ? lead : 0)}px`,
            "--table-head": `${String(rowHeight)}px`,
          } as CSSProperties
        }
      >
        <div
          ref={scrollRef}
          className="hd-table__scroll"
          role="grid"
          aria-label={label}
          aria-rowcount={
            isOpenEnded || isTotalCapped ? -1 : (total ?? rows.length) + 1
          }
          aria-busy={isLoading || undefined}
          tabIndex={0}
          onScroll={onScroll}
          onKeyDown={onKeyDown}
        >
          {header}
          {body}
        </div>
        {/* For the pointer alone: ← → scroll the grid, and a screen reader reads every column. */}
        {edges.start && (
          <button
            type="button"
            className="hd-table__more hd-table__more--start"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => scrollSideways(-1)}
          >
            <ChevronLeft />
          </button>
        )}
        {edges.end && (
          <button
            type="button"
            className="hd-table__more hd-table__more--end"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => scrollSideways(1)}
          >
            <ChevronRight />
          </button>
        )}
      </div>
      {(rows.length > 0 || footer !== undefined) && (
        <div className="hd-table__footer">
          <span>
            {selectable && selection.size > 0
              ? labels.table.selected(count(selection.size))
              : ""}
            {labels.table.rows(
              count(rows.length),
              total !== undefined && total !== rows.length && !isPast
                ? totalText({ total, isTotalCapped }, locale)
                : null,
              isOpenEnded || (isPast && hasMore === true)
            )}
          </span>
          {footer}
        </div>
      )}
    </div>
  );
};

export type { Column, RowKey, Sort, VirtualTableProps };
export { VirtualTable };
