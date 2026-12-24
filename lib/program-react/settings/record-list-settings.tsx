import {
  MoreRows,
  PatternState,
  ShellBar,
  TableCard,
  useInPanel,
  useInShell,
  WriteButton,
} from "@handijitcom/app-kit/react";
import type { AnyRecordDefinition } from "@handijitcom/app-kit/records";
import { recordChannelNames } from "@handijitcom/engine-kit";
import type { RecordDefinition } from "@handijitcom/engine-kit";
import {
  DataTable,
  formatNumber,
  Input,
  RecordLink,
  UIVariant,
} from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Search } from "react-bootstrap-icons";

import { useEngine } from "../engine/engine-provider";
import { ProgramRecordDialog } from "../engine/program-record-dialog";
import { useProgramRecordCells } from "../engine/program-record-cells";
import type { ProgramRecordDialogProps } from "../engine/program-record-dialog";
import { LIST_ROWS, shownText, useMoreList } from "../more-list";

/** How long the typing pauses before the list is searched. */
const SEARCH_PAUSE_MS = 250;
const NOT_FOUND = "Aramaya uyan kayıt yok.";

type ListedRow = Readonly<Record<string, unknown>> & { readonly id: string };

type RecordListSettingsProps<Row extends ListedRow> = Pick<
  ProgramRecordDialogProps,
  "fields" | "omitted" | "initial" | "spans" | "renderField"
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
};

/**
 * A page's tab that is a short record list (work types, departments): its rows in a table card, each
 * opening its dialog, over the engine's record. A column whose `key` is a field of the record is
 * edited in place as the definition allows (8.20), but one that gives its own `edit` or `readOnly`;
 * the record's name opens it. "Yeni …" is the page's primary in the top bar while
 * the tab is a `ListPage`'s `panel` (8.1); elsewhere it stands in the card. A list longer than 200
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
  ...form
}: RecordListSettingsProps<Row>): ReactElement => {
  const { recordOf } = useEngine();
  const definition = recordOf(record) as AnyRecordDefinition;
  const [dialog, setDialog] = useState<{ row: Row | null } | null>(null);
  const isInPanel = useInPanel();
  const isPagesTab = useInShell() && isInPanel;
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
  const cells = useProgramRecordCells<Row>(record, {
    onChanged: () => {
      page.reload();
      onChanged?.();
    },
  });
  const rows = page.data?.rows ?? [];
  const total = page.data?.total ?? 0;
  // A page's tab has its "Yeni …" where every page has it: the top bar.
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
      <TableCard
        {...(total > rows.length
          ? {
              footer: (
                <MoreRows onMore={page.more}>
                  {moreText(rows.length, total)}
                </MoreRows>
              ),
            }
          : {})}
        {...(isPagesTab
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
            columns={columns.map(editable)}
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
            page.reload();
            onChanged?.();
          }}
        />
      )}
    </>
  );
};

export type { RecordListSettingsProps };
export { RecordListSettings };
