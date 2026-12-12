import { fitColumns } from "@handijitcom/app-kit";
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
import type { KeyboardEvent, ReactElement, ReactNode, UIEvent } from "react";
import { ArrowDown, ArrowUp, ExclamationTriangle } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

/** A column of the table. */
type Column<Row> = {
  /** Unique among the columns. */
  key: string;
  /** The header text. */
  label: string;
  /** CSS grid track: `120px`, `minmax(160px, 2fr)`, `1fr`. */
  width: string;
  /** Alignment of the header and the cells (`end` for numbers). */
  align?: "start" | "end" | "center";
  /** The sort key sent to the data layer; omitted for an unsortable column. */
  sortKey?: string;
  /** The cell of a row. */
  render: (row: Row) => ReactNode;
  /** The header's tooltip. */
  hint?: string;
  /**
   * Rank in which the column gives way when the table is too narrow for every column's
   * narrowest width (1 goes first). Without a rank the column always stays.
   */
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

const cellClass = (align: Column<unknown>["align"]): string =>
  `hd-table__cell hd-table__cell--${align ?? "start"}`;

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
 * sorting, selection, columns that give way in a narrow window and the four states a list has
 * (loading, failed, empty, rows). Paged data asks for its next page through `onEndReached`.
 */
const VirtualTable = <Row,>({
  label,
  columns,
  rows,
  rowKey,
  total,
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
  const shown = useMemo(
    () => fitColumns(columns, tableWidth, selectable ? SELECT_COLUMN : 0),
    [columns, tableWidth, selectable]
  );
  const template = useMemo(
    () =>
      [
        ...(selectable ? [`${String(SELECT_COLUMN)}px`] : []),
        ...shown.map((column) => column.width),
      ].join(" "),
    [shown, selectable]
  );
  const moreExist = hasMore ?? (total !== undefined && rows.length < total);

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

  const onScroll = (event: UIEvent<HTMLDivElement>): void => {
    const element = event.currentTarget;
    setScrollTop(element.scrollTop);
    if (
      onEndReached !== undefined &&
      moreExist &&
      element.scrollTop + element.clientHeight >
        element.scrollHeight - rowHeight * END_THRESHOLD
    ) {
      onEndReached();
    }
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
      style={{ gridTemplateColumns: template, height: rowHeight }}
      role="row"
    >
      {selectable && (
        <span className="hd-table__cell" role="columnheader">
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
      {shown.map((column) => {
        const sorted = sort !== undefined && column.sortKey === sort.key;
        const content = (
          <>
            <span className="hd-table__label">{column.label}</span>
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
            className={cellClass(column.align)}
          >
            {column.sortKey !== undefined && onSort !== undefined ? (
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
        style={{ height: rows.length * rowHeight, position: "relative" }}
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
                <span className="hd-table__cell" role="gridcell">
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
              {shown.map((column) => (
                <span
                  key={column.key}
                  role="gridcell"
                  className={cellClass(column.align)}
                >
                  {column.render(row)}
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
  return (
    <div className="hd-table" data-testid={testId}>
      <div
        ref={scrollRef}
        className="hd-table__scroll"
        role="grid"
        aria-label={label}
        aria-rowcount={isOpenEnded ? -1 : (total ?? rows.length) + 1}
        aria-busy={isLoading || undefined}
        tabIndex={0}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
      >
        {header}
        {body}
      </div>
      {(rows.length > 0 || footer !== undefined) && (
        <div className="hd-table__footer">
          <span>
            {selectable && selection.size > 0
              ? labels.table.selected(count(selection.size))
              : ""}
            {labels.table.rows(
              count(rows.length),
              total !== undefined && total !== rows.length
                ? count(total)
                : null,
              isOpenEnded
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
