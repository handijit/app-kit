import {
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
import { DataTable, UIVariant } from "@handijitcom/ui";
import type { DataTableColumn } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { useEngine } from "../engine/engine-provider";
import { ProgramRecordDialog } from "../engine/program-record-dialog";
import type { ProgramRecordDialogProps } from "../engine/program-record-dialog";
import { useLoad } from "../use-load";

/** The most rows the section lists; a settings list is short. */
const ROWS = 200;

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
  /** Said under a list longer than it shows. */
  moreText?: (shown: number, total: number) => string;
};

/**
 * A page's tab that is a short record list (work types, departments): its rows in a table card, each
 * opening its dialog, over the engine's record. "Yeni …" is the page's primary in the top bar while
 * the tab is a `ListPage`'s `panel` (8.1); elsewhere it stands in the card.
 */
const RecordListSettings = <Row extends ListedRow = ListedRow>({
  record,
  label,
  addLabel,
  columns,
  emptyMessage,
  filters,
  onChanged,
  moreText = (shown, total) =>
    `${String(total)} kayıttan ilk ${String(shown)} tanesi gösteriliyor.`,
  ...form
}: RecordListSettingsProps<Row>): ReactElement => {
  const { call, recordOf } = useEngine();
  const definition = recordOf(record) as AnyRecordDefinition;
  const [dialog, setDialog] = useState<{ row: Row | null } | null>(null);
  const isInPanel = useInPanel();
  const isPagesTab = useInShell() && isInPanel;
  const page = useLoad(
    () =>
      call<{ rows: readonly Row[]; total: number }>(
        recordChannelNames(definition as unknown as RecordDefinition)
          .list as string,
        { limit: ROWS, ...(filters === undefined ? {} : { filters }) }
      ),
    [record, filters]
  );
  const rows = page.data?.rows ?? [];
  const total = page.data?.total ?? 0;
  // A page's tab has its "Yeni …" where every page has it: the top bar.
  const add = (
    <WriteButton
      type="button"
      variant={isPagesTab ? UIVariant.PRIMARY : UIVariant.SECONDARY}
      onClick={() => setDialog({ row: null })}
    >
      {addLabel}
    </WriteButton>
  );
  return (
    <>
      {isPagesTab && <ShellBar actions={add} />}
      <TableCard {...(isPagesTab ? {} : { toolbar: add })}>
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
            emptyMessage={emptyMessage}
            columns={[...columns]}
          />
          {total > rows.length && (
            <p className="hd-record-list__more">
              {moreText(rows.length, total)}
            </p>
          )}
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
