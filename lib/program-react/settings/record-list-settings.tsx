import { failureText } from "@handijitcom/app-kit";
import {
  MoreRows,
  PatternState,
  ShellBar,
  TableCard,
  useListActionPlace,
  WriteButton,
} from "@handijitcom/app-kit/react";
import type {
  AnyRecordDefinition,
  RecordRow,
} from "@handijitcom/app-kit/records";
import { rowOf, titleOf, useRecordTexts } from "@handijitcom/app-kit/records";
import { recordChannelNames } from "@handijitcom/engine-kit";
import type { RecordDefinition } from "@handijitcom/engine-kit";
import {
  DataTable,
  formatNumber,
  Input,
  RecordLink,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { createPortal } from "react-dom";
import { Search } from "react-bootstrap-icons";

import { useEngine } from "../engine/engine-provider";
import { ProgramRecordDialog } from "../engine/program-record-dialog";
import { useProgramRecordCells } from "../engine/program-record-cells";
import type { ProgramRecordDialogProps } from "../engine/program-record-dialog";
import { useRecordParts } from "../engine/record-parts";
import { answeredCount, LIST_ROWS, shownText, useMoreList } from "../more-list";

/** How long the typing pauses before the list is searched. */
const SEARCH_PAUSE_MS = 250;
/** How long the notice with "Geri al" stays after a delete, as on a record screen. */
const UNDO_MS = 10_000;
const NOT_FOUND = "Aramaya uyan kayıt yok.";

type ListedRow = Readonly<Record<string, unknown>> & { readonly id: string };

type RecordListSettingsProps<Row extends ListedRow> = Pick<
  ProgramRecordDialogProps,
  | "fields"
  | "omitted"
  | "initial"
  | "more"
  | "hints"
  | "spans"
  | "renderField"
  | "refFilters"
> & {
  /** The record: its definition's id or its channels' base (`workorder.type`). */
  record: string;
  /** The list's name ("İş türleri"). */
  label: string;
  /** "Yeni iş türü": the button and the new record's dialog. */
  addLabel: string;
  columns: readonly DataTableColumn<Row>[];
  /** "Henüz iş türü yok.". */
  emptyMessage: string;
  /** The rows listed, as the record's list takes them (`{ active: [true] }`). */
  filters?: Readonly<Record<string, unknown>>;
  /** After a row is written (another section shows it). */
  onChanged?: () => void;
  /** Said under a list longer than it shows, beside "Daha fazla göster". */
  moreText?: (shown: number, total: number) => string;
  /**
   * 8.21: "Sil" at the end of a row: done at once and taken back from its notice, as on a record
   * screen. What main refuses is said in its words. A function: which rows have it.
   */
  canRemove?: boolean | ((row: Row) => boolean);
  /** 8.21: a row's own buttons, before "Sil". */
  rowActions?: (row: Row) => ReactNode;
};

/**
 * A page's tab that is a short record list (work types, departments): its rows in a table card, each
 * opening its dialog, over the engine's record. A column whose `key` is a field of the record is
 * edited in place as the definition allows (8.20), but one that gives its own `edit` or `readOnly`;
 * the record's name opens it. "Yeni …" is the page's primary in the top bar while
 * it is the only list of a `ListPage`'s `panel` (8.1); beside other lists, and elsewhere, it is a
 * secondary button of its own card, at the heading of its section. A list longer than 200
 * rows is searched over the record's searched fields and drawn 200 rows at a time (8.15).
 */
const RecordListSettings = <Row extends ListedRow = ListedRow>({
  record,
  label,
  addLabel,
  columns,
  emptyMessage,
  filters,
  onChanged,
  moreText = (shown, total) => shownText(shown, formatNumber(total)),
  canRemove = false,
  rowActions,
  ...form
}: RecordListSettingsProps<Row>): ReactElement => {
  const { recordOf } = useEngine();
  const definition = recordOf(record) as AnyRecordDefinition;
  const [dialog, setDialog] = useState<{ row: Row | null } | null>(null);
  const place = useListActionPlace();
  const isPagesTab = place === "bar";
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const page = useMoreList<Row>(
    recordChannelNames(definition as unknown as RecordDefinition)
      .list as string,
    {
      ...(filters === undefined ? {} : { filters }),
      ...(search === "" ? {} : { search }),
    }
  );
  const changed = (): void => {
    page.reload();
    onChanged?.();
  };
  const cells = useProgramRecordCells<Row>(record, {
    onChanged: changed,
    ...(form.refFilters === undefined ? {} : { refFilters: form.refFilters }),
  });
  const { client, terms } = useRecordParts(record);
  const texts = useRecordTexts().remove;
  const isRemoving = useRef(false);
  const restore = async (row: RecordRow, name: string): Promise<void> => {
    try {
      rowOf(await client.restore({ id: row.id, version: row.version }));
      toast.success(texts.restored(name));
    } catch (cause) {
      toast.error(failureText(texts.restoreFailed, cause));
    }
    changed();
  };
  const nameOf = (row: Row): string =>
    titleOf(definition, row as unknown as RecordRow) || label;
  const remove = async (row: Row): Promise<void> => {
    // A second press while the first is on its way would be refused for the row's new version.
    if (isRemoving.current) return;
    isRemoving.current = true;
    const name = nameOf(row);
    try {
      const gone = rowOf(
        await client.remove({ id: row.id, version: Number(row["version"]) })
      );
      toast.success(texts.done(terms.one, name), {
        duration: UNDO_MS,
        action: {
          label: texts.undo,
          onClick: () => void restore(gone, name),
        },
      });
    } catch (cause) {
      toast.error(failureText(texts.failed, cause));
    }
    isRemoving.current = false;
    changed();
  };
  const hasRemove = (row: Row): boolean =>
    typeof canRemove === "function" ? canRemove(row) : canRemove;
  const actions: DataTableColumn<Row>[] =
    canRemove === false && rowActions === undefined
      ? []
      : [
          {
            key: "actions",
            srLabel: "İşlemler",
            align: "end",
            isPrintHidden: true,
            render: (row) => (
              // The row under it opens on a click.
              <span
                className="hd-list__row-actions"
                role="presentation"
                onClick={(event) => event.stopPropagation()}
              >
                {rowActions?.(row)}
                {hasRemove(row) && (
                  <WriteButton
                    type="button"
                    variant={UIVariant.GHOST}
                    size={UISize.SMALL}
                    aria-label={`${texts.action}: ${nameOf(row)}`}
                    onClick={() => void remove(row)}
                  >
                    {texts.action}
                  </WriteButton>
                )}
              </span>
            ),
          },
        ];
  const rows = page.data?.rows ?? [];
  const total = page.data?.total ?? 0;
  const answered = page.data === null ? 0 : answeredCount(page.data);
  // The one list of a page's tab has its "Yeni …" where every page has it: the top bar.
  const add = (
    <WriteButton
      type="button"
      isNew
      variant={isPagesTab ? UIVariant.PRIMARY : UIVariant.SECONDARY}
      onClick={() => setDialog({ row: null })}
    >
      {addLabel}
    </WriteButton>
  );
  // The length of the whole list, not of what a search finds: the box stays while it is used.
  const [length, setLength] = useState(0);
  if (search === "" && !page.isLoading && total !== length) setLength(total);
  const isSearched = Object.values(definition.fields).some(
    (field) => "search" in field && field.search === true
  );
  // A short list has no search box; a long one keeps it, however little a search finds.
  const find = isSearched && length > LIST_ROWS && (
    <div className="hd-list__search">
      <Input
        type="search"
        aria-label={`${label} içinde ara`}
        placeholder={`${label} içinde ara`}
        prefix={<Search aria-hidden="true" />}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
      />
    </div>
  );
  /** The column as its field says: edited in place, or its record's name, which opens it. */
  const editable = (column: DataTableColumn<Row>): DataTableColumn<Row> => {
    if (column.key === definition.title)
      return {
        ...column,
        readOnly: "page",
        render: (row, index) => {
          const name = column.render?.(row, index);
          return typeof name === "string" && name !== "" ? (
            <RecordLink onOpen={() => setDialog({ row })}>{name}</RecordLink>
          ) : (
            name
          );
        },
      };
    return column.edit === undefined && column.readOnly === undefined
      ? { ...column, ...cells(column.key) }
      : column;
  };
  return (
    <>
      {isPagesTab && <ShellBar actions={add} />}
      {typeof place === "object" && createPortal(add, place)}
      <TableCard
        {...(total > answered
          ? {
              footer: (
                <MoreRows onMore={page.more}>
                  {moreText(answered, total)}
                </MoreRows>
              ),
            }
          : {})}
        {...(place !== "card"
          ? find === false
            ? {}
            : { toolbar: find }
          : {
              toolbar: (
                <>
                  {find}
                  {add}
                </>
              ),
            })}
      >
        <PatternState
          isLoading={page.data === null}
          error={page.error}
          onRetry={page.reload}
        >
          <DataTable<Row>
            label={label}
            rows={[...rows]}
            getRowKey={(row) => row.id}
            onRowActivate={(row) => setDialog({ row })}
            emptyMessage={search === "" ? emptyMessage : NOT_FOUND}
            columns={[...columns.map(editable), ...actions]}
          />
        </PatternState>
      </TableCard>
      {dialog !== null && (
        <ProgramRecordDialog
          {...form}
          record={record}
          row={dialog.row}
          title={
            dialog.row === null
              ? addLabel
              : String(dialog.row[definition.title] ?? label)
          }
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      )}
    </>
  );
};

export type { RecordListSettingsProps };
export { RecordListSettings };
